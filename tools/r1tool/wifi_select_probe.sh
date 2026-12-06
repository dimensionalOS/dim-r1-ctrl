#!/bin/bash
# runs ON the R1 as root: N unpinned reconnects of the saved profile, logging which AP it picks and how the link does
N=${1:-10}; U=c03195d7-8ad7-45b3-872d-63bf166412bf
OUT=/home/nvidia/r1wifi_logs/select_probe_$(date -u +%Y%m%dT%H%M%SZ).log
nmcli connection modify --temporary uuid $U 802-11-wireless.bssid ""
for i in $(seq $N); do
    t0=$(date +%s.%N)
    nmcli --wait 30 connection up uuid $U > /dev/null 2>&1
    t1=$(date +%s.%N)
    sleep 8
    gw=$(ip route show default dev wlan0 | awk '{print $3; exit}')
    loss=$(ping -I wlan0 -c 10 -i 0.2 -W 1 "$gw" 2>/dev/null | grep -o "[0-9]*% packet loss")
    link=$(iw dev wlan0 link | grep -E "Connected|freq|signal|rx bitrate|tx bitrate" | tr -s '\t\n' '  ')
    echo "$(date -u +%T) try $i up=$(printf %.1f $(echo "$t1-$t0" | bc))s gw_ping=$loss $link" >> $OUT
    sleep 40
done
echo "$(date -u +%T) done" >> $OUT
