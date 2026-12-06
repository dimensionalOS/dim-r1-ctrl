#!/bin/bash
# Runs ON the R1, as root, from /run/r1wifi (tmpfs: gone on reboot, like every change it guards).
# r1tool copies it there; nothing here writes under /etc or survives a reboot.
#   snapshot    record the Wi-Fi state to go back to (only once per arm; a re-arm keeps the first)
#   restore     put the recorded state back: driver, its proc knobs, power save, the NM connection
#   watchdog    loop: no keepalive for TTL s -> restore; still offline 120 s later -> reboot
#   status      what's recorded, what's live
set -u
DIR=/run/r1wifi
SNAP=$DIR/original
IFACE=wlan0
CONN_UUID=c03195d7-8ad7-45b3-872d-63bf166412bf
ORIG_DRIVER=rtl8822ce
OTHER_DRIVERS="rtw88_8822ce rtw88_8822c rtw88_pci rtw88_core rtw89_8852ce"
PROC=/proc/net/rtl88x2ce/$IFACE

# the log also goes to the home folder: /run is wiped by the reboot it may end in, and this R1 keeps no journal across boots
PERSIST=/home/nvidia/r1wifi_logs
log() {
    echo "$(date -u +%FT%TZ) $*" | tee -a $DIR/log >> $PERSIST/log
    logger -t r1wifi "$*"
}

# kernel messages since the last call, into the persistent log (driver unload/load trouble shows up here)
log_kernel() {
    dmesg --time-format iso | tail -n 40 | grep -i -E "rtl|rtw|8822|wlan|pci|hung|blocked|call trace|oops" >> $PERSIST/log
}

# everything about the Wi-Fi device's state, for when it doesn't come back
log_state() {
    {
        echo "--- state ($1) $(date -u +%FT%TZ)"
        rfkill list 2>&1
        ip -br link 2>&1 | grep -E "wlan|p2p"
        iw dev 2>&1
        nmcli -t dev 2>&1 | grep -E "wifi|wlan"
        nmcli -t -f NAME,DEVICE con show --active 2>&1
        systemctl is-active NetworkManager wpa_supplicant 2>&1 | tr '\n' ' '; echo
        journalctl -u NetworkManager -u wpa_supplicant --since "-3min" --no-pager 2>&1 | tail -n 25
        dmesg --time-format iso 2>&1 | tail -n 25
    } >> $PERSIST/log
}

# the usual reasons a reloaded driver stays down, tried in order until it's online
reconnect_hard() {
    nmcli --wait 30 connection up uuid $CONN_UUID ifname $IFACE >> $PERSIST/log 2>&1 && online && return 0
    log "reconnect: rfkill unblock + nmcli device set managed"
    rfkill unblock wifi
    nmcli device set $IFACE managed yes >> $PERSIST/log 2>&1
    nmcli --wait 30 connection up uuid $CONN_UUID ifname $IFACE >> $PERSIST/log 2>&1 && online && return 0
    log "reconnect: restarting wpa_supplicant and NetworkManager"
    systemctl restart wpa_supplicant NetworkManager
    sleep 10
    nmcli --wait 30 connection up uuid $CONN_UUID ifname $IFACE >> $PERSIST/log 2>&1 && online && return 0
    return 1
}

# a reboot that fires unless cancelled: armed before any step that could hang (a stuck rmmod would block the restore)
arm_quick_reboot() {
    systemctl stop r1wifi-quickreboot.timer 2>/dev/null
    systemd-run --quiet --collect --unit=r1wifi-quickreboot --on-active="$1" --timer-property=AccuracySec=1s /bin/systemctl reboot
    log "quick reboot armed: $1"
}
cancel_quick_reboot() {
    systemctl stop r1wifi-quickreboot.timer 2>/dev/null && log "quick reboot cancelled"
}

online() {
    local gw
    gw=$(ip route show default dev $IFACE 2>/dev/null | awk '{print $3; exit}')
    [ -n "$gw" ] && ping -I $IFACE -c 1 -W 2 "$gw" >/dev/null 2>&1 && return 0
    ping -I $IFACE -c 1 -W 2 1.1.1.1 >/dev/null 2>&1
}

snapshot() {
    mkdir -p $SNAP
    if [ -f $SNAP/done ]; then
        log "snapshot kept (taken $(cat $SNAP/done))"
        return
    fi
    lsmod | awk '{print $1}' | grep -x -E "rtl8822ce|rtw88_.*|rtw89_.*" > $SNAP/modules
    for knob in ampdu_enable bw_mode; do
        [ -r $PROC/$knob ] && cat $PROC/$knob > $SNAP/proc_$knob
    done
    iw dev $IFACE get power_save | awk '{print $3}' > $SNAP/power_save
    # the boot line sets firmware_class.path=/etc/firmware; try_driver rtw88 points it elsewhere
    cat /sys/module/firmware_class/parameters/path > $SNAP/firmware_path
    iw dev $IFACE link > $SNAP/link
    date -u +%FT%TZ > $SNAP/done
    log "snapshot: modules=$(tr '\n' ' ' < $SNAP/modules) ampdu=$(cat $SNAP/proc_ampdu_enable 2>/dev/null) ps=$(cat $SNAP/power_save)"
}

restore() {
    [ -f $SNAP/done ] || { log "restore: no snapshot, nothing to do"; return 1; }
    # one driver change at a time: the watchdog and a try_driver can both decide to restore
    exec 9>$DIR/lock
    flock 9
    log "restore: start"
    local reload=0
    for m in $OTHER_DRIVERS; do
        if lsmod | awk '{print $1}' | grep -qx "$m"; then
            reload=1
        fi
    done
    lsmod | awk '{print $1}' | grep -qx $ORIG_DRIVER || reload=1
    [ -f $DIR/driver_params_changed ] && reload=1
    if [ $reload = 1 ]; then
        log "restore: reloading $ORIG_DRIVER (unloading: $(lsmod | awk '{print $1}' | grep -x -E 'rtl8822ce|rtw.*' | tr '\n' ' '))"
        # rmmod too: a build loaded with insmod isn't in modprobe's index
        for m in $OTHER_DRIVERS; do modprobe -r "$m" 2>/dev/null || rmmod "$m" 2>/dev/null; done
        modprobe -r $ORIG_DRIVER 2>/dev/null || rmmod $ORIG_DRIVER 2>/dev/null
        [ -f $SNAP/firmware_path ] && echo -n "$(cat $SNAP/firmware_path)" > /sys/module/firmware_class/parameters/path
        modprobe $ORIG_DRIVER
        rm -f $DIR/driver_params_changed
        for _ in $(seq 30); do
            ip link show $IFACE >/dev/null 2>&1 && break
            sleep 1
        done
    fi
    # phydm debug: single-stream TX back on path A (the default) and the debug override off
    echo "trxpath 1 3 3 1" > $PROC/odm/cmd 2>/dev/null; echo "trxpath 0" > $PROC/odm/cmd 2>/dev/null
    for f in $SNAP/proc_*; do
        [ -f "$f" ] || continue
        knob=${f#$SNAP/proc_}
        [ -w $PROC/$knob ] && echo "$(cat $f)" > $PROC/$knob
    done
    iw dev $IFACE set power_save "$(cat $SNAP/power_save)" 2>/dev/null
    # drop any `nmcli connection modify --temporary` by re-reading the saved profile, then reconnect
    # `connection load` does NOT drop a `modify --temporary`: clear the BSSID pin explicitly
    nmcli connection load /etc/NetworkManager/system-connections/dimensional-wpa2.nmconnection
    nmcli connection modify --temporary uuid $CONN_UUID 802-11-wireless.bssid "" 2>/dev/null
    reconnect_hard || log_state "restore: still offline"
    systemctl start arc-net-watchdog.timer 2>/dev/null
    log "restore: done, link: $(iw dev $IFACE link | grep -E 'rx bitrate|SSID' | tr -s '\t\n' '  ')"
    flock -u 9
}

watchdog() {
    local ttl=${1:-150}
    log "watchdog: armed, ttl ${ttl}s"
    touch $DIR/keepalive
    while true; do
        sleep 5
        if [ -f $DIR/disarm ]; then
            rm -f $DIR/disarm
            log "watchdog: disarmed"
            exit 0
        fi
        local age=$(( $(date +%s) - $(stat -c %Y $DIR/keepalive) ))
        if [ $age -gt "$ttl" ]; then
            log "watchdog: no keepalive for ${age}s -> restore (reboot in 4 min unless back online)"
            arm_quick_reboot 4min
            restore
            log_kernel
            for _ in $(seq 24); do
                if online; then
                    cancel_quick_reboot
                    log "watchdog: online after restore; watchdog done"
                    exit 0
                fi
                sleep 5
            done
            log "watchdog: still offline 120 s after restore -> reboot now"
            systemctl reboot
            exit 0
        fi
    done
}

# WARNING (2026-12-05): on the R1 a live unload/reload of this chip's driver leaves it unable to scan until a hardware
# watchdog reset; only use this when a reboot is acceptable.
# Swap in another driver build from $2 (a dir of .ko files, loaded with insmod: nothing installed), then give it 90 s to get
# back online; if it doesn't, restore. Runs as its own root unit so a dropped ssh can't leave it half done.
#   try_driver vendor <dir> [module params...]   dir/rtl8822ce.ko
#   try_driver rtw88  <dir>                      dir/rtw88_{core,pci,8822c,8822ce}.ko, firmware in dir/firmware/rtw88/
try_driver() {
    local kind=$1 dir=$2
    shift 2
    touch $DIR/driver_params_changed
    log "try_driver: $kind from $dir $*"
    arm_quick_reboot 6min
    exec 9>$DIR/lock
    flock 9
    log "try_driver: unloading"
    modprobe -r $ORIG_DRIVER || rmmod $ORIG_DRIVER
    for m in $OTHER_DRIVERS; do modprobe -r "$m" 2>/dev/null || rmmod "$m" 2>/dev/null; done
    log "try_driver: unloaded: $(lsmod | awk '{print $1}' | grep -x -E 'rtl8822ce|rtw.*' | tr '\n' ' ')"
    log_kernel
    if [ "$kind" = stock ]; then
        modprobe $ORIG_DRIVER
    elif [ "$kind" = vendor ]; then
        # modprobe -r of the stock driver also drops cfg80211, which the build needs
        modprobe cfg80211
        insmod "$dir/rtl8822ce.ko" "$@"
    else
        [ -d "$dir/firmware" ] && echo -n "$dir/firmware" > /sys/module/firmware_class/parameters/path
        modprobe mac80211
        for m in rtw88_core rtw88_pci rtw88_8822c rtw88_8822ce; do
            insmod "$dir/$m.ko" || log "try_driver: insmod $m failed"
        done
    fi
    log "try_driver: loaded: $(lsmod | awk '{print $1}' | grep -x -E 'rtl8822ce|rtw.*' | tr '\n' ' ')"
    log_kernel
    for _ in $(seq 30); do
        ip link show $IFACE >/dev/null 2>&1 && break
        sleep 1
    done
    log_state "try_driver: loaded"
    reconnect_hard || log_state "try_driver: reconnect failed"
    for _ in $(seq 9); do
        if online; then
            cancel_quick_reboot
            flock -u 9
            log "try_driver: online with $kind: $(iw dev $IFACE link | grep -E 'SSID|rx bitrate|tx bitrate' | tr -s '\t\n' '  ')"
            return 0
        fi
        sleep 5
    done
    log "try_driver: $kind not online after 90 s -> restore"
    log_kernel
    flock -u 9
    restore
    log_kernel
    online && cancel_quick_reboot
}

# The overnight failure: the AP keeps sending to the R1 at VHT MCS0 on one stream for hours, retransmitting frames the R1
# already has, until a reassociation. When it shows: snapshot the driver, leave it alone for 10 min (one snapshot a minute)
# so the state can be studied, then test one cause at a time: Block Ack reset alone, then reassociation; log what worked.
diag_snapshot() {
    local dir=$1
    mkdir -p $dir
    for f in rx_signal rx_stat trx_info rx_logs all_sta_info sta_tp_info btcoex rx_ampdu txbf_cap rate_ctl napi_info odm/phl_info; do
        [ -r $PROC/$f ] && cat $PROC/$f > $dir/$(basename $f).txt 2>&1
    done
    iw dev $IFACE link > $dir/link.txt
    iw dev $IFACE station dump > $dir/station.txt 2>&1
    cat /proc/interrupts | grep -E "rtl88x2ce" > $dir/irq.txt
    uptime > $dir/uptime.txt
}

stuck_now() {
    iw dev $IFACE link | grep -q -E "rx bitrate: .*VHT-MCS 0 .*VHT-NSS 1"
}

doctor() {
    local period=30 stuck=0 episode=0
    log "doctor: watching"
    while true; do
        sleep $period
        if stuck_now; then stuck=$((stuck + 1)); else stuck=0; fi
        [ $stuck -lt 4 ] && continue
        episode=$((episode + 1))
        local diag=$PERSIST/episode_$(date -u +%Y%m%dT%H%M%SZ)
        diag_snapshot $diag/0_start
        log "EPISODE $episode: rx stuck at VHT MCS0 NSS1 for $((stuck * period)) s; studying it untouched for 10 min ($diag)"
        for minute in 1 2 3 4 5 6 7 8 9 10; do
            sleep 60
            diag_snapshot $diag/1_untouched_${minute}min
        done
        if ! stuck_now; then
            log "EPISODE $episode: cleared by itself within 10 min: $(iw dev $IFACE link | grep 'rx bitrate')"
            stuck=0
            continue
        fi
        log "EPISODE $episode: still stuck after 10 min; test 1: Block Ack reset only"
        echo 0 > $PROC/rx_ampdu
        sleep 2
        echo 255 > $PROC/rx_ampdu
        sleep 120
        diag_snapshot $diag/2_after_ba_reset
        if ! stuck_now; then
            log "EPISODE $episode: Block Ack reset cleared it: $(iw dev $IFACE link | grep 'rx bitrate')"
            stuck=0
            continue
        fi
        log "EPISODE $episode: Block Ack reset did NOT clear it; test 2: reassociate (same profile)"
        nmcli --wait 30 connection up uuid $CONN_UUID ifname $IFACE >> $PERSIST/log 2>&1
        sleep 60
        diag_snapshot $diag/3_after_reassociate
        log "EPISODE $episode: after reassociation: $(iw dev $IFACE link | grep -E 'Connected|rx bitrate' | tr -s '\t\n' '  ')"
        stuck=0
    done
}

# Next boot only: start with another driver build instead of the stock one (a live swap wedges this chip). The boot's
# first step deletes the setup again, so any later boot is stock; if Wi-Fi isn't up 5 min in, that boot reboots.
#   boot_driver <dir>   dir has the .ko files and load_order (one file name per line), optional firmware/
BOOT_DIR=/home/nvidia/r1wifi_drivers
boot_driver() {
    local dir=$1
    [ -f "$dir/load_order" ] || { echo "$dir/load_order missing" >&2; return 1; }
    rm -rf $BOOT_DIR/next && mkdir -p $BOOT_DIR && cp -r "$dir" $BOOT_DIR/next && cp "$0" $BOOT_DIR/failsafe.sh
    if [ "$(awk '{print $1; exit}' $BOOT_DIR/next/load_order)" = "$ORIG_DRIVER.ko" ]; then
        # a build of the same driver: modprobe itself loads ours (udev's autoload too), stock if ours fails to load
        local args=$(awk '{$1=""; print; exit}' $BOOT_DIR/next/load_order)
        printf 'install %s /sbin/insmod %s/next/%s.ko%s || /sbin/modprobe --ignore-install %s%s\n' \
            $ORIG_DRIVER $BOOT_DIR $ORIG_DRIVER "$args" $ORIG_DRIVER "$args" > /etc/modprobe.d/r1wifi-oneshot.conf
    else
        printf 'blacklist %s\ninstall %s /bin/false\n' $ORIG_DRIVER $ORIG_DRIVER > /etc/modprobe.d/r1wifi-oneshot.conf
    fi
    cat > /etc/systemd/system/r1wifi-oneshot.service <<EOF
[Unit]
Description=r1tool: this boot only, load the Wi-Fi driver in $BOOT_DIR/next (deletes itself first)
DefaultDependencies=no
After=local-fs.target
Before=NetworkManager.service

[Service]
Type=oneshot
ExecStart=$BOOT_DIR/failsafe.sh boot_driver_run

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload && systemctl enable r1wifi-oneshot.service
    log "boot_driver: next boot loads $(tr '\n' ' ' < $BOOT_DIR/next/load_order)from $BOOT_DIR/next"
}

boot_driver_run() {
    # undo the setup so the boot after this one is stock: the unit first, the modprobe line once the driver is loaded
    # (an install line loads ours even if udev gets there first; removing it early let udev load the stock one)
    rm -f /etc/systemd/system/r1wifi-oneshot.service /etc/systemd/system/multi-user.target.wants/r1wifi-oneshot.service
    systemctl daemon-reload
    if grep -q "^install $ORIG_DRIVER /sbin/insmod" /etc/modprobe.d/r1wifi-oneshot.conf 2>/dev/null; then
        for _ in $(seq 60); do
            lsmod | awk '{print $1}' | grep -qx $ORIG_DRIVER && break
            sleep 1
        done
        lsmod | awk '{print $1}' | grep -qx $ORIG_DRIVER || modprobe $ORIG_DRIVER
    fi
    rm -f /etc/modprobe.d/r1wifi-oneshot.conf
    log "boot_driver_run: setup removed; loaded now: $(lsmod | awk '{print $1}' | grep -x -E 'rtl8822ce|rtw.*' | tr '\n' ' ')srcversion $(cat /sys/module/$ORIG_DRIVER/srcversion 2>/dev/null)"
    if lsmod | awk '{print $1}' | grep -qx $ORIG_DRIVER; then
        # the install line already loaded it (ours, or stock as its fallback)
        systemd-run --quiet --collect --unit=r1wifi-bootcheck --on-active=5min $BOOT_DIR/failsafe.sh boot_driver_check
        return 0
    fi
    [ -d $BOOT_DIR/next/firmware ] && echo -n "$BOOT_DIR/next/firmware" > /sys/module/firmware_class/parameters/path
    modprobe cfg80211
    modprobe mac80211
    # each line: a .ko and its module parameters (insmod reads no modprobe.d options)
    while read -r ko args; do
        [ -n "$ko" ] && { insmod "$BOOT_DIR/next/$ko" $args || log "boot_driver_run: insmod $ko failed"; }
    done < $BOOT_DIR/next/load_order
    log_kernel
    systemd-run --quiet --collect --unit=r1wifi-bootcheck --on-active=5min $BOOT_DIR/failsafe.sh boot_driver_check
}

boot_driver_check() {
    if online; then
        log "boot_driver_check: online with $(lsmod | awk '{print $1}' | grep -E '^rtw' | tr '\n' ' '): $(iw dev $IFACE link | grep -E 'rx bitrate|tx bitrate' | tr -s '\t\n' '  ')"
    else
        log_state "boot_driver_check: offline"
        log "boot_driver_check: offline 5 min after boot -> reboot (the next boot is stock)"
        systemctl reboot
    fi
}

# Every 10 s, one JSON line of everything the driver and the link say, into ~/r1wifi_logs/record_<day>.jsonl (for review).
record() {
    local every=${1:-10}
    log "record: every ${every}s into $PERSIST/record_<day>.jsonl"
    while true; do
        {
            printf '{"t":"%s","uptime_s":%s,"load":"%s"' "$(date -u +%FT%T.%3NZ)" "$(cut -d' ' -f1 /proc/uptime)" "$(cut -d' ' -f1-3 /proc/loadavg)"
            iw dev $IFACE link | awk -F': ' '/Connected/{split($0,a," "); printf ",\"bssid\":\"%s\"", a[3]} /freq|signal|rx bitrate|tx bitrate|RX:|TX:/{gsub(/^[ \t]+/,"",$1); gsub(/ /,"_",$1); gsub(/"/,"",$2); printf ",\"%s\":\"%s\"", $1, $2}'
            sed -n -E 's/.*dropped by Driver: ([0-9]+)/,"drv_dropped":\1/p; s/.*Seq_Num Less.*: ([0-9]+)/,"drv_seq_behind":\1/p; s/.*Reorder Time-out.*: ([0-9]+)/,"drv_reorder_timeout":\1/p; s/.*Packet Loss Counts: ([0-9]+)/,"drv_lost":\1/p' $PROC/trx_info | tr -d '\n'
            sed -n -E 's/^(core_rx_pre_data|core_rx_pre_data_err|core_rx_post_indicate_reoder|os_indicate)=([0-9]+)/,"\1":\2/p' $PROC/rx_logs | tr -d '\n'
            sed -n -E 's/.*rx_rate = ([A-Z0-9]+), rssi_a = ([0-9]+).*rssi_b = ([0-9]+).*/,"rx_rate":"\1","rssi_a":\2,"rssi_b":\3/p; ' $PROC/rx_signal | tr -d '\n'
            awk -F'[:(]' '/rx_ofdm_pwr/{p=$2; s=$4; sub(/dBm.*/,"",p); n++; printf ",\"path%d_pwr_snr\":\"%s/%s\"", n, p, s+0}' $PROC/rx_signal
            sed -n -E 's/.*tx_rate : ([^ ]+) +rx_rate : ([^,]+), rx_rate_bmc : ([^,]+).*/,"ap_tx_rate":"\1","sta_rx_rate":"\2","bmc_rate":"\3"/p; s/.*\[TP\] Tx : ([0-9]+).*Rx : ([0-9]+).*/,"tp_tx_kbps":\1,"tp_rx_kbps":\2/p' $PROC/sta_tp_info | tr -d '\n'
            printf ',"ba":"%s"' "$(grep -E '^tid=' $PROC/all_sta_info | awk -F'[=, ]+' '{printf "%s:%s:%s:%s ", $2, $4, $6, $8}')"
            printf ',"rate_hist":"%s"' "$(sed -n '/rx_per_rate_cnt/,/^$/p' $PROC/rx_stat | grep -E '^[0-9a-f]{8}' | tr -s ' \n' ' ')"
            printf ',"irq":%s}\n' "$(awk '/rtl88x2ce/{s=0; for(i=2;i<=9;i++) s+=$i; print s}' /proc/interrupts)"
        } >> "$PERSIST/record_$(date -u +%F).jsonl" 2>/dev/null
        sleep "$every"
    done
}

status() {
    echo "snapshot: $(cat $SNAP/done 2>/dev/null || echo none)"
    echo "keepalive age: $(( $(date +%s) - $(stat -c %Y $DIR/keepalive 2>/dev/null || date +%s) ))s"
    echo "modules: $(lsmod | awk '{print $1}' | grep -x -E 'rtl8822ce|rtw88_.*|rtw89_.*' | tr '\n' ' ')"
    echo "ampdu_enable: $(cat $PROC/ampdu_enable 2>/dev/null || echo n/a)  power_save: $(iw dev $IFACE get power_save | awk '{print $3}')"
    iw dev $IFACE link | grep -E "SSID|freq|signal|bitrate" | sed 's/^\s*/link: /'
    systemctl list-units --no-pager --no-legend 'r1wifi-*' | sed 's/^/unit: /'
    systemctl list-timers --no-pager --no-legend 'r1wifi-*' | sed 's/^/timer: /'
}

mkdir -p $DIR $PERSIST
case "${1:-status}" in
    snapshot) snapshot ;;
    restore) restore ;;
    watchdog) watchdog "${2:-150}" ;;
    status) status ;;
    try_driver) shift; try_driver "$@" ;;
    doctor) doctor ;;
    record) record "${2:-10}" ;;
    boot_driver) boot_driver "$2" ;;
    boot_driver_run) boot_driver_run ;;
    boot_driver_check) boot_driver_check ;;
    *) echo "usage: $0 snapshot|restore|watchdog [ttl]|status|try_driver vendor|rtw88 <dir> [params]" >&2; exit 2 ;;
esac
