#!/usr/bin/env -S deno run -A
// Varied traffic toward and from the R1, around the clock, so its Wi-Fi failure can be caught and tied to what was
// happening: idle stretches, heartbeat-like small packets, camera-like uplink, uploads, both ways, bursts, CPU load on
// the R1 and a stay on the other mesh node. Every step is one JSON line in --log (start, end, kind, rate, result).
// Runs the iperf3 clients on --peer (a LAN machine) against an iperf3 server it keeps up on the R1.
import { Command } from "jsr:@cliffy/command@1.0.0-rc.7"
import { $ } from "https://esm.sh/dax-sh@0.42.0"

const { options } = await new Command()
    .name("wifi_traffic_program")
    .option("--r1 <host:string>", "R1 ssh", { default: "nvidia@100.68.53.40" })
    .option("--r1-ip <ip:string>", "R1 LAN address the peer dials", { default: "10.10.167.201" })
    .option("--password <pw:string>", "R1 sudo password", { default: "nvidia" })
    .option("--peer <host:string>", "LAN peer ssh", { default: "dimos@100.78.115.90" })
    .option("--iperf <path:string>", "iperf3 on the peer", {
        default: "/home/dimos/r1_battery_2026-12-05/iperf3-result/bin/iperf3",
    })
    .option("--log <file:string>", "JSONL log", { required: true })
    .option("--until <iso:string>", "stop after this time", { required: true })
    .option("--no-roam", "skip the step that moves the R1 to the other mesh node (keeps one long association)")
    .parse(Deno.args)

const port = 5230
const ssh = (host, cmd) => $`ssh -o ConnectTimeout=10 -o ServerAliveInterval=10 ${host} ${cmd}`.noThrow()
const sudo = (cmd) => ssh(options.r1, `sudo -S -p '' bash -c ${$.escapeArg(cmd)}`).stdinText(`${options.password}\n`)
const record = (entry) => Deno.writeTextFile(options.log, JSON.stringify(entry) + "\n", { append: true })

/** iperf3 from the peer; `args` adds direction/rate; answers the received Mbit/s (or the error) */
async function iperf(seconds, args) {
    await ssh(options.r1, `pgrep -f "^iperf3 -s -p ${port}" >/dev/null || iperf3 -s -p ${port} -D`)
    const result = await ssh(options.peer, `${options.iperf} -c ${options.r1Ip} -p ${port} -t ${seconds} -J ${args}`)
        .timeout(`${seconds + 60}s`).stdout("piped").stderr("piped")
    try {
        const end = JSON.parse(result.stdout).end
        const sum = end.sum_received ?? end.sum
        return { mbps: Number((sum.bits_per_second / 1e6).toFixed(1)), lost_percent: sum.lost_percent }
    } catch {
        return { error: (result.stdout + result.stderr).slice(-300) }
    }
}

// each step: [kind, minutes, run(minutes) -> result]
const steps = [
    ["idle", 20, async (m) => { await $.sleep(`${m}m`); return {} }],
    ["heartbeat_udp_64kbit_both_ways", 10, (m) => iperf(m * 60, "-u -b 64K -l 200 --bidir")],
    ["camera_uplink_8mbit", 15, (m) => iperf(m * 60, "-R -b 8M")],
    ["upload_toward_r1_20mbit", 10, (m) => iperf(m * 60, "-b 20M")],
    ["bidir_30mbit", 10, (m) => iperf(m * 60, "--bidir -b 30M")],
    ["burst_max_toward_r1", 1, () => iperf(30, "-P 4")],
    ["burst_max_from_r1", 1, () => iperf(30, "-P 4 -R")],
    ["r1_cpu_load_with_camera_uplink", 10, async (m) => {
        await sudo(`for i in $(seq 12); do timeout ${m * 60} sh -c 'while :; do :; done' >/dev/null 2>&1 & done`)
        return iperf(m * 60, "-R -b 8M")
    }],
    ["idle", 30, async (m) => { await $.sleep(`${m}m`); return {} }],
    ["other_mesh_node_9e30_with_upload", 15, async (m) => {
        // a stay on the other node (runtime only: --temporary, then the saved profile is reloaded)
        const uuid = "c03195d7-8ad7-45b3-872d-63bf166412bf"
        const back = `nmcli connection modify --temporary uuid ${uuid} 802-11-wireless.bssid \"\" && nmcli --wait 30 connection up uuid ${uuid}`
        // the R1 goes back by itself even if this program loses it
        await sudo(`systemd-run --quiet --collect --unit=r1wifi-roamback --on-active=${m + 2}min bash -c ${$.escapeArg(back)}`)
        await sudo(`nmcli connection modify --temporary uuid ${uuid} 802-11-wireless.bssid 9E:30:66:58:CC:EE && nmcli --wait 30 connection up uuid ${uuid}`)
        const result = await iperf((m - 1) * 60, "-b 20M")
        await sudo(`systemctl stop r1wifi-roamback.timer; ${back}`)
        return result
    }],
]

const until = new Date(options.until).getTime()
let round = 0
while (Date.now() < until) {
    round++
    for (const [kind, minutes, run] of steps) {
        if (options.roam === false && kind.startsWith("other_mesh_node")) {
            continue
        }
        if (Date.now() >= until) {
            break
        }
        const start = new Date().toISOString()
        let result
        try {
            result = await run(minutes)
        } catch (error) {
            result = { error: String(error).slice(0, 300) }
        }
        const link = (await ssh(options.r1, "iw dev wlan0 link | grep -E 'Connected|rx bitrate|tx bitrate' | tr -s '\\t\\n' '  '").stdout("piped")).stdout.trim()
        await record({ round, kind, minutes, start, end: new Date().toISOString(), ...result, r1_link_after: link })
    }
}
