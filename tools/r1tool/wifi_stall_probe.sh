#!/bin/bash
# runs ON the R1 as root: stay on BSSID $1 for $2 s, sampling the TX path every second, then go back to the saved profile
B=$1; SECS=$2; U=c03195d7-8ad7-45b3-872d-63bf166412bf; P=/proc/net/rtl88x2ce/wlan0
OUT=/home/nvidia/r1wifi_logs/stall_probe_$(date -u +%Y%m%dT%H%M%SZ)_${B//:/}.log
back="nmcli connection modify --temporary uuid $U 802-11-wireless.bssid \"\"; nmcli --wait 30 connection up uuid $U"
systemd-run --quiet --collect --unit=r1wifi-probeback --on-active=$((SECS + 120))s bash -c "$back"
echo "$(date -u +%T) pin $B for $SECS s" >> $OUT
nmcli connection modify --temporary uuid $U 802-11-wireless.bssid $B
nmcli --wait 30 connection up uuid $U >> $OUT 2>&1
end=$(( $(date +%s) + SECS ))
while [ $(date +%s) -lt $end ]; do
    {
        echo "== $(date -u +%T.%3N)"
        iw dev wlan0 link | grep -E "Connected|signal|bitrate" | tr -s '\t\n' '  '; echo
        tc -s qdisc show dev wlan0 | grep -E "backlog|dropped" | tr -s '\n' ' '; echo
        grep -E "free_xmitframe_cnt|free_xmitbuf_cnt|hwq.accnt|hw_mgmt_q" $P/trx_info | tr '\n' ' '; echo
        for q in /sys/class/net/wlan0/queues/tx-*; do printf "%s inflight=%s " "${q##*/}" "$(cat $q/byte_queue_limits/inflight 2>/dev/null)"; done; echo
        cat /sys/class/net/wlan0/statistics/tx_packets /sys/class/net/wlan0/statistics/tx_dropped /sys/class/net/wlan0/statistics/tx_errors | tr '\n' ' '; echo
        grep -E "tx_rate|rx_rate|\[TP\]" $P/sta_tp_info | tr -s '\n' ' '; echo
    } >> $OUT 2>&1
    sleep 1
done
systemctl stop r1wifi-probeback.timer 2>/dev/null
eval "$back" >> $OUT 2>&1
echo "$(date -u +%T) back on the saved profile: $(iw dev wlan0 link | grep -E 'Connected|rx bitrate' | tr -s '\t\n' '  ')" >> $OUT
