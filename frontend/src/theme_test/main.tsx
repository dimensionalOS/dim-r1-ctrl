// The theme test page (theme-test.html): every themed piece of this app with fixed sample data and no backend, robot
// or network, for screenshots in each Desktop skin (before and after a theme change, then diffed). ?skin=<id> picks
// the skin (theme-test.html), ?section=<name> shows one section alone (the shooter only captures the first screen).
// The pieces use the app's own CSS classes and components (styles.css, dimos-react, ui/icons.tsx, ui/Stepper.tsx); the
// canvases use the app's own palette readers (ui/MapPanel.tsx themePalette, ui/PlotPanel.tsx readTheme / drawPlot).
import { createRoot } from "react-dom/client"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { AppProvider, Badge, Button, Card, Checkbox, Disclosure, EmptyState, Field, Heading, Kbd, NumberInput, SearchInput, Segmented, Select, Slider, Tabs, Text, TextInput, ThumbStick, Toggle } from "dimos-react"
import "../styles.css"
import "./theme_test.css"
import { Icon } from "../ui/icons.tsx"
import { Stepper } from "../ui/Stepper.tsx"
import { RobotIcon } from "../ui/RobotIcon.tsx"
import { Unavailable } from "../ui/Unavailable.tsx"
import { useMobile } from "../ui/useMobile.ts"
import { PANEL_KINDS } from "../ui/panelCatalog.ts"
import { SERIES_COLORS } from "../core/plot.ts"
import { drawCamera, drawDepth, drawMap, drawSamplePlot, SAMPLE_PLOT } from "./canvases.ts"
import { sampleScene } from "./scene.ts"

const noop = () => {}

/** A canvas drawn once it has its size, and again on a skin change (the drawings read the theme). */
function Drawn({ draw, className }: { draw: (canvas: HTMLCanvasElement) => void; className?: string }) {
    const canvas = useRef<HTMLCanvasElement>(null)
    useEffect(() => {
        const redraw = () => canvas.current && draw(canvas.current)
        // again whenever its box changes (the legend and fonts settle after the first frame) and once the fonts are in
        const resized = new ResizeObserver(redraw)
        resized.observe(canvas.current!)
        document.fonts.ready.then(redraw)
        addEventListener("dimos-react-theme", redraw)
        return () => {
            resized.disconnect()
            removeEventListener("dimos-react-theme", redraw)
        }
    }, [])
    return <canvas ref={canvas} className={className} />
}

function Scene3D() {
    const host = useRef<HTMLDivElement>(null)
    const [problem, setProblem] = useState<string | null>(null)
    useEffect(() => sampleScene(host.current!, setProblem), [])
    return <><div ref={host} className="scene" />{problem && <Unavailable what="3D view" reason={problem} />}</>
}

/** A panel's frame as ui/Panel.tsx draws it (header: title, cog, info, actions, ×; the tools row; the body). */
function Frame({ title, zone = "right", info, tools, bodyClass = "panel-body", className = "", cog = true, collapsed = false, headless = false, children, style }: {
    title: string
    zone?: "stage" | "left" | "right" | "float"
    info?: string
    tools?: ReactNode
    bodyClass?: string
    className?: string
    cog?: boolean
    collapsed?: boolean
    headless?: boolean
    children?: ReactNode
    style?: React.CSSProperties
}) {
    const actions = zone === "stage" ? ["float"] : zone === "float" ? ["dock", "main"] : ["chevron-up", "main", "float"]
    return (
        <section className={`lv-panel zone-${zone} ${collapsed ? "collapsed" : ""} ${headless ? "headless" : ""} ${className}`} style={style} aria-label={title}>
            {!headless && (
                <header className="panel-head">
                    <span className="panel-title"><span>{title}</span></span>
                    {cog && <Button className="dr-btn--icon icon-button panel-cog" aria-label={`${title} settings`}><Icon name="settings" size={14} /></Button>}
                    {info !== undefined && <span className="panel-info">{info}</span>}
                    <span className="panel-actions" role="toolbar">
                        {actions.map((name) => <Button key={name} className="dr-btn--icon icon-button panel-action" aria-label={name}><Icon name={name} size={14} /></Button>)}
                        <Button className="dr-btn--icon icon-button panel-close" aria-label={`Close ${title}`}><Icon name="close" size={13} /></Button>
                    </span>
                </header>
            )}
            {tools && !collapsed && <div className="panel-tools panel-chrome">{tools}{headless && info !== undefined && <span className="panel-info">{info}</span>}</div>}
            {!collapsed && <div className={`panel-content ${bodyClass}`}>{children}</div>}
            {zone === "float" && !collapsed && ["se", "sw", "ne", "nw"].map((corner) => <div key={corner} className={`panel-resize ${corner}`} />)}
        </section>
    )
}

// ── sections ──

function BatteryChip({ tone, text, percent, charging = false }: { tone: "ok" | "warn" | "bad" | "stale"; text: string; percent: number; charging?: boolean }) {
    const fill = (Math.max(percent, 4) / 100) * 15
    return (
        <span className={`bar-chip bar-battery battery-${tone} ${tone === "ok" ? "quiet" : ""}`}>
            <svg className="battery-icon" width="24" height="13" viewBox="0 0 24 13" aria-hidden="true">
                <rect x="0.75" y="0.75" width="19.5" height="11.5" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <rect x="21" y="4" width="2.25" height="5" rx="1" fill="currentColor" />
                <rect className="battery-fill" x="3" y="3" width={fill} height="7" rx="1" />
                {charging && <path className="battery-bolt" d="M11.5 1.5 7.5 7h3l-1 4.5 4-5.5h-3z" />}
            </svg>
            <span className="bar-value">{text}</span>
        </span>
    )
}

function LinkChip({ tone, rate, ms }: { tone: "ok" | "warn" | "bad"; rate: string; ms: string }) {
    return (
        <button type="button" className={`bar-chip tone-${tone} bar-button bar-link ${tone === "ok" ? "quiet" : ""}`}>
            <span className="bar-dot" />
            <span className="bar-value bar-link-value">
                <span className="bar-num bar-num-rate">{rate}</span><span className="bar-unit">Mbps</span><span className="bar-sep">·</span><span className="bar-num bar-num-ms">{ms}</span><span className="bar-unit">ms</span>
            </span>
        </button>
    )
}

function RecordControl({ recording }: { recording: boolean }) {
    return (
        <Card glass padded={false} className={`record-control ${recording ? "recording" : ""}`}>
            <div className="record-split">
                <Button size="sm" variant={recording ? "danger" : "default"} className={`record-toggle ${recording ? "recording" : ""}`} pressed={recording}>
                    <span className="record-dot" />
                    {recording
                        ? <span className="record-live"><span className="record-label">Stop recording</span><Text mono className="record-clock">01:24</Text><Text mono className="record-extra">· 412 MB</Text></span>
                        : <span className="record-label">Record</span>}
                </Button>
                <Button size="sm" className="dr-btn--icon record-more" aria-label="Recording options">
                    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">{[5, 12, 19].map((x) => <rect key={x} x={x - 2} y={10} width={4} height={4} rx={2} fill="currentColor" />)}</svg>
                </Button>
            </div>
        </Card>
    )
}

function StopButton() {
    return <Button className="top-stop"><span>STOP</span><Kbd className="lv-kbd">Space</Kbd></Button>
}

function SettingsButton({ badge, pressed = false }: { badge: number; pressed?: boolean }) {
    return (
        <Button className="top-settings" pressed={pressed}>
            <Icon name="settings" size={15} />
            <span>Settings</span>
            {badge > 0 && <span className="count-badge">{badge}</span>}
        </Button>
    )
}

function BarSection() {
    return (
        <div className="tt-stack">
            <header className="main-bar tt-bar">
                <div className="main-bar-side left">
                    <StopButton />
                    <Button className="go-to-named"><Icon name="pin" size={14} /><span>Go to</span></Button>
                    <span className="bar-chip tone-ok bar-button"><Icon name="gamepad" size={14} /><span className="bar-value">Xbox pad</span></span>
                </div>
                <div className="main-bar-middle"><LinkChip tone="ok" rate="12.4" ms="38" /></div>
                <div className="main-bar-side right">
                    <RecordControl recording={false} />
                    <BatteryChip tone="ok" text="86%" percent={86} />
                    <SettingsButton badge={3} />
                </div>
            </header>
            <header className="main-bar tt-bar">
                <div className="main-bar-side left"><StopButton /></div>
                <div className="main-bar-middle"><LinkChip tone="warn" rate="2.1" ms="412" /></div>
                <div className="main-bar-side right">
                    <span className="bar-chip tone-warn bar-button"><Icon name="warn" size={14} /><span className="bar-value">TF: 2 issues</span></span>
                    <RecordControl recording />
                    <BatteryChip tone="warn" text="18%" percent={18} charging />
                    <SettingsButton badge={0} pressed />
                </div>
            </header>
            <header className="main-bar tt-bar tt-bar-halt">
                <div className="main-bar-side left"><StopButton /></div>
                <div className="main-bar-middle"><LinkChip tone="bad" rate="0.0" ms="2400" /></div>
                <div className="main-bar-side right">
                    <span className="bar-chip tone-bad bar-cpu"><span className="bar-value">CPU 99%</span></span>
                    <BatteryChip tone="bad" text="6%" percent={6} />
                    <BatteryChip tone="stale" text="51%" percent={51} />
                    <SettingsButton badge={12} />
                </div>
                <div className="drive-halt-banner" role="alert">
                    <span>Disengaged: the link was over 600 ms for 2 s</span>
                    <Button className="dr-btn--icon drive-halt-cog" aria-label="Max latency setting"><Icon name="settings" size={14} /></Button>
                    <Button className="reconnect-button">Reconnect</Button>
                </div>
            </header>
            <div className="tt-row">
                <span className="lv-kbd dr-kbd">W</span>
                <div className="dock-drive moving">
                    <div className="keys"><div><span className="key">Q</span><span className="key down">W</span><span className="key">E</span></div><div><span className="key">A</span><span className="key">S</span><span className="key down">D</span></div></div>
                    <span className="key shift down">⇧</span>
                    <div className="hud-readout"><div className="line">0.50 m/s · 0.30 rad/s</div><button type="button" className="drive-topic-chip">→ /cmd_vel</button></div>
                </div>
                <div className="dock-drive halted"><div className="drive-halt">Disengaged: link lost <Button className="reconnect-button">Reconnect</Button></div></div>
                <div className="drive-key-grid">
                    <span className="key shift down">⇧</span>
                    <div className="drive-key-rows"><div><span className="key empty" /><span className="key down">W</span><span className="key empty" /></div><div><span className="key">A</span><span className="key">S</span><span className="key">D</span></div></div>
                </div>
            </div>
        </div>
    )
}

function PhoneBarSection() {
    return (
        <div className="tt-phone-stage">
            <div className="phone-corners">
                <Button className="dr-btn--icon corner-button view-switch" aria-label="Panels"><Icon name="camera" size={17} /><span className="view-switch-label">front_camera</span><Icon name="chevron-down" size={12} /></Button>
                <div className="corner-chips">
                    <LinkChip tone="ok" rate="8.2" ms="54" />
                    <span className="bar-chip tone-warn bar-button"><Icon name="warn" size={14} /><span className="bar-value">TF</span></span>
                    <BatteryChip tone="ok" text="72%" percent={72} />
                </div>
                <RecordControl recording={false} />
                <Button className="dr-btn--icon corner-button" aria-label="Command palette"><Icon name="search" size={17} /></Button>
                <Button className="dr-btn--icon corner-button" pressed aria-label="Settings"><Icon name="settings" size={18} /></Button>
            </div>
            <PhoneHud />
        </div>
    )
}

function PhoneHud({ halted = false }: { halted?: boolean }) {
    return (
        <div className="drive-hud mobile">
            <ThumbStick className="stick-zone left" label="forward / back" axes="y" onMove={noop} />
            {halted
                ? <button type="button" className="drive-halt-pill">Disengaged · tap to reconnect</button>
                : (
                    <>
                        <div className="hud-speed left"><Stepper label="Driving speed" min={0.05} max={3} step={0.05} value={0.5} format={(value) => `${value.toFixed(2)} m/s`} onChange={noop} /></div>
                        <div className="hud-speed right"><Stepper label="Turning speed" min={0.05} max={3} step={0.05} value={0.05} format={(value) => `${value.toFixed(2)} rad/s`} onChange={noop} /></div>
                    </>
                )}
            <div className="hud-center">
                <Badge className="hud-note">0.42 m/s · 0.10 rad/s</Badge>
                <Button className="stop-button">STOP</Button>
                <Button className="boost-button" pressed>FAST ON</Button>
            </div>
            <ThumbStick className="stick-zone right" label="turn" axes="x" onMove={noop} />
        </div>
    )
}

function SceneSection({ mobile }: { mobile: boolean }) {
    return (
        <div className="tt-fill">
            <Frame title="3D view" zone="stage" headless={mobile} info="lidar 10 Hz · 48k pts" className="scene-slot" bodyClass="" tools={
                <div className="scene-tools">
                    <Button className="dr-btn--icon icon-button scene-clouds" aria-label="Layers"><Icon name="layers" size={14} /><span className="scene-count">6</span></Button>
                    <Button className="dr-btn--icon icon-button snapshot-gallery" aria-label="Snapshots"><Icon name="download" size={14} /><span className="scene-count">2</span></Button>
                    <span className="scene-rate">30 fps</span>
                </div>
            }>
                <Scene3D />
                <div className="view-controls panel-chrome">
                    <Button className="dr-btn--icon view-control view-follow" pressed aria-label="Follow"><Icon name="target" size={15} /></Button>
                    <Button className="dr-btn--icon view-control" aria-label="Top down"><Icon name="grid" size={15} /></Button>
                </div>
                <button type="button" className="tf-footnote"><Icon name="warn" size={13} /><span>camera_link: no transform for 3 s</span></button>
                {!mobile && <div className="manipulating-note">Planning to the target… <Button size="sm">Cancel</Button></div>}
            </Frame>
        </div>
    )
}

function CameraTools({ fill }: { fill: boolean }) {
    return (
        <div className="camera-tools">
            <div className="camera-tabs" role="tablist">
                <button type="button" className="camera-tab on">front_camera</button>
                <button type="button" className="camera-tab">wrist</button>
                <button type="button" className="camera-tab depth">depth</button>
                <span className="camera-tab gone">(gone) rear</span>
            </div>
            <Button className="dr-btn--icon icon-button camera-fit labeled" pressed={fill}><Icon name={fill ? "fill" : "fit"} size={14} /><span className="icon-label">{fill ? "Fill" : "Fit"}</span></Button>
            <div className="camera-quality panel-chrome open"><Button className="dr-btn--icon quality-gear" aria-label="Latency or quality"><Icon name="settings" size={14} /></Button></div>
        </div>
    )
}

function CameraSection({ mobile }: { mobile: boolean }) {
    return (
        <div className={`tt-grid ${mobile ? "" : "two"}`}>
            <Frame title="Camera" zone="right" info="640×480 · 30 fps" className="camera-video" bodyClass="camera-body" tools={<CameraTools fill={false} />}>
                <Drawn draw={drawCamera} className="camera-media" />
                <svg className="camera-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <rect x="57" y="37" width="18" height="28" fill="none" stroke="#5ccfe6" strokeWidth="0.6" />{/* theme-ok: theme test's fixed sample data (stands in for robot data) */}
                </svg>
                <div className="camera-stalled">stalled 2.4 s</div>
            </Frame>
            <Frame title="Camera" zone="left" info="depth 0.3–4 m" className="camera-video" bodyClass="camera-body" tools={<CameraTools fill />}>
                <div className="depth-host"><Drawn draw={drawDepth} /></div>
                <div className="camera-takeover">Another page is driving<Button size="sm">Take over</Button></div>
            </Frame>
            {!mobile && (
                <Card padded={false} className="quality-menu tt-static">
                    <div className="quality-title">Latency ↔ quality</div>
                    <button type="button" className="quality-option on"><span className="quality-name">Fast</span><span className="quality-about">lowest latency, softer picture</span></button>
                    <button type="button" className="quality-option"><span className="quality-name">Balanced</span><span className="quality-about">the default</span></button>
                    <button type="button" className="quality-option"><span className="quality-name">Sharp</span><span className="quality-about">full quality, more delay</span></button>
                </Card>
            )}
            {!mobile && <div className="camera-body tt-empty-camera"><div className="camera-placeholder"><Icon name="camera" size={22} />Waiting for front_camera…</div></div>}
        </div>
    )
}

function MapSection() {
    return (
        <div className="tt-fill">
            <Frame title="2D Map" zone="stage" info="map 160×100 @ 0.05 m" bodyClass="map-body">
                <Drawn draw={drawMap} className="map-canvas" />
                <div className="map-controls panel-chrome">
                    <Button className="dr-btn--icon map-control map-settings" pressed aria-label="Map settings"><Icon name="settings" size={15} /></Button>
                    <Button className="dr-btn--icon map-control map-follow" pressed aria-label="Follow"><Icon name="target" size={15} /></Button>
                </div>
                <div className="map-problem">costmap: no message for 4 s</div>
                <Button className="map-recenter"><Icon name="target" size={12} />Recenter</Button>
                <Card padded={false} className="map-settings-menu tt-map-menu">
                    <div className="map-setting"><span>Map</span><Select size="sm" value="map" options={[["map", "/map"], ["lidar", "/lidar (from above)"]]} onChange={noop} /></div>
                    <div className="map-setting"><span>Overlay</span><Select size="sm" value="cost" options={[["cost", "/global_costmap"]]} onChange={noop} /></div>
                    <div className="map-slice">
                        <span className="map-slice-bound"><Icon name="slice-above" size={13} /> above <NumberInput size="sm" className="number" value={1.2} step={0.1} onChange={noop} /></span>
                        <span className="map-slice-frame">base_link</span>
                        <span className="map-slice-bound"><Icon name="slice-below" size={13} /> below <NumberInput size="sm" className="number" value={0.2} step={0.1} onChange={noop} /></span>
                    </div>
                    <span className="map-source">/map · 160×100 @ 0.05 m</span>
                </Card>
            </Frame>
        </div>
    )
}

function PlotSection({ mobile }: { mobile: boolean }) {
    return (
        <div className="tt-fill">
            <Frame title="Plot 1" zone="float" info="4 series" bodyClass="plot-body" tools={
                <div className="plot-tools">
                    <Button size="sm" className="dr-btn--icon" aria-label="Add a series"><Icon name="plus" size={14} /></Button>
                    <Button size="sm" className="dr-btn--icon" aria-label="Download CSV"><Icon name="download" size={14} /></Button>
                    <Button size="sm" className="dr-btn--icon" aria-label="Clear"><Icon name="trash" size={14} /></Button>
                </div>
            }>
                <div className="plot-legend">
                    {SAMPLE_PLOT.series.map((series, index) => (
                        <button type="button" key={series.id} className={`plot-legend-item ${index === 3 ? "off" : ""}`}>
                            <span className="plot-swatch" style={{ background: series.color }} />
                            <span className="plot-legend-label">{series.label}</span>
                            <span className="plot-legend-value">{["0.42", "-0.31", "0.68", "0.12"][index]}</span>
                            {index === 0 && <span className="plot-legend-stats">min -0.40 · max 0.80 · mean 0.21</span>}
                        </button>
                    ))}
                </div>
                <div className="plot-canvas-wrap">
                    <Drawn draw={drawSamplePlot} className="plot-canvas" />
                    <div className="plot-readout" style={{ left: "30%", top: "20%" }}>
                        <div className="plot-readout-time">-7.6 s</div>
                        {SAMPLE_PLOT.series.slice(0, 3).map((series, index) => <div key={series.id} className="plot-readout-row"><span className="plot-swatch" style={{ background: series.color }} />{series.label}<b>{["0.51", "-0.62", "0.71"][index]}</b></div>)}
                    </div>
                </div>
            </Frame>
            {!mobile && (
            <div className="tt-side">
                <Card padded={false} className="plot-picker tt-static">
                    <div className="plot-picker-search"><SearchInput value="odom" onChange={noop} placeholder="Topic or field…" /></div>
                    <div className="plot-picker-list">
                        <button type="button" className="plot-picker-row on"><span className="plot-picker-name">/odom</span><span className="plot-picker-type">nav_msgs.Odometry</span></button>
                        <div className="plot-picker-fields"><button type="button" className="plot-picker-field on">twist.twist.linear.x</button><button type="button" className="plot-picker-field">pose.pose.position.x</button></div>
                        <button type="button" className="plot-picker-row"><span className="plot-picker-name">/cmd_vel</span><span className="plot-picker-type">geometry_msgs.Twist</span></button>
                    </div>
                </Card>
                <div className="plot-settings">
                    <div className="plot-settings-head">Series</div>
                    <div className="plot-series-settings">
                        <div className="plot-series-head"><input type="color" className="plot-color" value={SERIES_COLORS[0]} onChange={noop} /><TextInput value="cmd_vel linear.x" onChange={noop} /></div>
                        <div className="plot-series-row"><span className="plot-inline">× <NumberInput size="sm" value={1} onChange={noop} /></span><span className="plot-inline">+ <NumberInput size="sm" value={0} onChange={noop} /></span></div>
                    </div>
                    <div className="plot-empty tt-plot-empty"><Icon name="plot" size={22} />Pick a topic's number to plot</div>
                </div>
            </div>
            )}
        </div>
    )
}

function StatusRows() {
    const rows: [string, string, string][] = [["Robot", "alfred · wheeled", ""], ["Link", "12.4 Mbps · 38 ms", "tone-ok"], ["Battery", "18%", "tone-warn"], ["Lease", "held by another page", "tone-bad"], ["Fixed frame", "world", ""]]
    return (
        <div className="status-panel">
            <div className="status-robot"><RobotIcon type="wheeled" size={28} /><span className="status-format"><span className="status-format-label">robot type</span>Wheeled</span></div>
            <dl className="status-rows">{rows.map(([label, value, tone]) => <div key={label} className="status-row"><dt>{label}</dt><dd className={tone}>{value}</dd></div>)}</dl>
        </div>
    )
}

function PanelsSection({ mobile }: { mobile: boolean }) {
    return (
        <div className={`tt-grid ${mobile ? "" : "three"}`}>
            <Frame title="Status" zone="left"><StatusRows /></Frame>
            <Frame title="Transforms" zone="left" info="2 issues" className="has-issues">
                <div className="tf-tree">
                    {[["world", "0.0 s", ""], ["  odom", "0.0 s", "highlighted"], ["    base_link", "0.1 s", ""], ["      camera_link", "3.2 s", "stale"], ["      lidar", "—", "flagged"]].map(([name, age, state]) => (
                        <div key={name} className={`tf-frame ${state}`}><span className="tf-name">{name}</span><span className="tf-age">{age}</span></div>
                    ))}
                </div>
            </Frame>
            {!mobile && <Frame title="Layers" zone="right">
                <div className="layer-group">
                    <h3 className="dr-h3"><button type="button" className="layer-group-title">Point clouds<span className="layer-group-count">2</span></button></h3>
                    <div className="layer-row">
                        <div className="layer-line"><Checkbox value onChange={noop} aria-label="lidar" /><button type="button" className="layer-name"><span className="topic-name">/lidar</span><span className="topic-type">PointCloud2</span></button><span className="chevron open"><Icon name="chevron-right" size={12} /></span></div>
                        <div className="layer-status">48,213 points · 10 Hz</div>
                        <div className="layer-settings">
                            <div className="cloud-controls">
                                <div className="cloud-presets"><button type="button" className="cloud-preset on">Live</button><button type="button" className="cloud-preset">Map</button></div>
                                <Select size="sm" className="cloud-color" value="height" options={[["height", "height"], ["solid", "solid"]]} onChange={noop} />
                                <input type="color" className="cloud-solid" value="#7fd4ff" onChange={noop} />{/* theme-ok: theme test's fixed sample data (stands in for robot data) */}
                            </div>
                            <div className="gradients tt-gradients">{["memworld", "viridis", "turbo", "inferno"].map((name, index) => <button type="button" key={name} className={`gradient-swatch ${index === 0 ? "on" : ""}`} style={{ background: ["linear-gradient(90deg,#3b2a8a,#2aa1c9,#f4e04d)", "linear-gradient(90deg,#440154,#21918c,#fde725)", "linear-gradient(90deg,#30123b,#1ae4b6,#fa7d22,#7a0403)", "linear-gradient(90deg,#000004,#bc3754,#fcffa4)"][index] }} />)}</div>{/* theme-ok: theme test's fixed sample data (stands in for robot data) */}
                        </div>
                    </div>
                    <div className="layer-row"><div className="layer-line"><Checkbox value={false} onChange={noop} aria-label="map" /><button type="button" className="layer-name"><span className="topic-name">/global_costmap</span><span className="topic-type">OccupancyGrid</span></button></div><div className="layer-status problem">no message for 4 s</div></div>
                    <details className="other-topics" open><summary>3 other topics</summary><div className="other-topic"><span>/joint_states</span><span className="dim">JointState</span></div></details>
                </div>
            </Frame>}
            {!mobile && <Frame title="Snapshots" zone="float">
                <div className="snapshot-grid">
                    {["3D view · 12:04", "camera · 12:05"].map((caption) => (
                        <figure key={caption} className="snapshot-tile">
                            <button type="button" className="snapshot-thumb"><Drawn draw={drawCamera} className="tt-thumb" /></button>
                            <figcaption><span className="snapshot-caption">{caption}</span><span className="snapshot-actions"><Button size="sm" className="dr-btn--icon"><Icon name="download" size={13} /></Button></span></figcaption>
                        </figure>
                    ))}
                </div>
            </Frame>}
            <Frame title="Arm joints" zone="right" collapsed style={{ alignSelf: "start" }} />
        </div>
    )
}

function SettingsSection() {
    return (
        <div className="tt-fill">
            <Frame title="Settings" zone="right">
                <div className="app-settings">
                    <Button className="keyboard-shortcuts-button"><Icon name="gamepad" size={14} />Keyboard shortcuts<Kbd className="lv-kbd">?</Kbd></Button>
                    <section className="set-group">
                        <h4 className="set-group-title">Driving</h4>
                        <div className="set-card">
                            <Field inline className="set-row" label="Driving speed"><Stepper label="Driving speed" min={0.05} max={3} step={0.05} value={0.5} format={(value) => `${value.toFixed(2)} m/s`} onChange={noop} /></Field>
                            <Field inline className="set-row" label="Turning speed"><Stepper label="Turning speed" min={0.05} max={3} step={0.05} value={3} format={(value) => `${value.toFixed(2)} rad/s`} onChange={noop} /></Field>
                            <Field inline className="set-row" label="Invert turn"><Toggle value onChange={noop} /></Field>
                            <div className="set-row set-row-stack drive-topics-field">
                                <div className="set-row-line"><span className="dr-field-label">Output topic</span><Segmented size="sm" label="Output topic" items={[["auto", "Auto"], ["custom", "Custom"]]} value="auto" onChange={noop} /></div>
                                <div className="drive-topics drive-topics-auto">/cmd_vel</div>
                            </div>
                            <button type="button" className="set-row set-link"><span className="set-link-label">Gamepad<span className="set-row-note">Xbox pad · <code>left stick</code> drives</span></span><span className="set-chevron">›</span></button>
                        </div>
                    </section>
                    <section className="set-group">
                        <h4 className="set-group-title">3D view</h4>
                        <div className="set-card">
                            <Field inline className="set-row" label="Grid"><Toggle value={false} onChange={noop} /></Field>
                            <Field inline className="set-row" label="Point size"><Slider min={0.01} max={0.5} step={0.01} value={0.04} format={(value) => `${value.toFixed(2)} m`} onChange={noop} /></Field>
                            <Field inline className="set-row" label="Colour by"><Select value="height" options={[["height", "height"], ["intensity", "intensity"]]} onChange={noop} /></Field>
                        </div>
                    </section>
                    <Disclosure variant="card" className="set-group set-fold" title="Advanced" defaultOpen><div className="set-card"><Field inline className="set-row" label="Max latency"><NumberInput value={600} unit="ms" onChange={noop} /></Field></div></Disclosure>
                </div>
            </Frame>
        </div>
    )
}

function ControlsSection() {
    return (
        <div className="tt-grid">
            <div className="tt-side tt-pad">
                <Heading level={3} className="tt-label">Point style</Heading>
                <div className="style-picker">
                    {[["default", "Default", "points sized by distance"], ["disc", "Spheres", "shaded discs"], ["square", "Squares", "flat, fastest"], ["splat", "Splats", "soft blobs"]].map(([kind, name, about], index) => (
                        <button type="button" key={kind} className={`style-card ${index === 0 ? "on" : ""}`}><span className={`style-swatch swatch-${kind}`} /><span className="style-name">{name}</span><span className="style-about">{about}</span></button>
                    ))}
                </div>
                <Tabs size="sm" label="Joint control" items={[["joints", "Joint control"], ["settings", "Settings"]]} value="joints" onChange={noop} />
                <Field inline label="Robot type"><div className="robot-type-row"><RobotIcon type="dog" size={24} /><Select value="auto" options={[["auto", "Auto (wheeled)"], ["dog", "Dog"]]} onChange={noop} /></div></Field>
                <Field label="Name"><TextInput value="Kitchen counter" onChange={noop} /></Field>
                <p className="hint">A hint, muted. <button type="button" className="link">a link</button> <span className="warn-text">a warning</span> <span className="ok-text">ok</span></p>
                <p className="problem">A problem: the planner is not running.</p>
                <div className="button-row"><Button variant="primary">Primary</Button><Button>Default</Button><Button variant="danger">Danger</Button><Button disabled>Disabled</Button></div>
                <div className="button-row"><Badge tone="ok" dot>ok</Badge><Badge tone="warn">warn</Badge><Badge tone="danger">failed</Badge><Badge>idle</Badge></div>
            </div>
        </div>
    )
}

function NetworkSection({ mobile }: { mobile: boolean }) {
    const streams = [["front_camera", "video", 6.1, 1], ["lidar", "PointCloud2", 3.4, 2], ["odom", "Odometry", 0.4, 3], ["tf", "TFMessage", 0.2, 4]] as const
    const width = 600, height = 140
    const bands = [0.55, 0.3, 0.1, 0.05]
    return (
        <Card padded className="net-panel tt-net">
            <div className="net-tiles">
                <div className="net-tile"><div className="net-tile-label">Link</div><div className="net-tile-value"><span className="wifi-bars">{[1, 2, 3, 4].map((bar) => <i key={bar} className={bar <= 3 ? "on" : ""} style={{ height: 3 + bar * 3 }} />)}</span>12.4<span className="net-tile-unit">Mbps</span></div><div className="net-tile-detail">peak 18.2 Mbps</div></div>
                <div className="net-tile"><div className="net-tile-label">Latency</div><div className="net-tile-value"><span className="net-dot tone-ok" />38<span className="net-tile-unit">ms</span></div><div className="net-tile-detail">p95 61 ms</div></div>
                <div className="net-tile"><div className="net-tile-label">Video</div><div className="net-tile-value"><span className="net-dot tone-warn" />142<span className="net-tile-unit">ms</span></div><div className="net-tile-detail">glass to glass</div></div>
                <div className="net-tile"><div className="net-tile-label">Dropped</div><div className="net-tile-value"><span className="net-dot tone-bad" />3<span className="net-tile-unit">/s</span></div><div className="net-tile-detail">lidar</div></div>
            </div>
            <div className="net-charts">
                <figure className="net-chart">
                    <figcaption>Throughput <span className="dim">· last 60 s</span></figcaption>
                    <div className="net-plot" style={{ height }}>
                        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" width="100%" height={height}>
                            <g className="net-grid">{[20, 60, 100].map((y) => <line key={y} x1="30" x2={width} y1={y} y2={y} />)}<text x="2" y="24">15</text><text x="2" y="64">10</text><text x="2" y="104">5</text></g>
                            {bands.map((share, layer) => {
                                const base = bands.slice(layer + 1).reduce((sum, value) => sum + value, 0)
                                const top = (x: number) => height - 10 - (base + share) * (90 + 30 * Math.sin(x / 70))
                                const bottom = (x: number) => height - 10 - base * (90 + 30 * Math.sin(x / 70))
                                const xs = Array.from({ length: 29 }, (_, index) => 30 + index * 20)
                                const points = [...xs.map((x) => `${x},${top(x)}`), ...xs.reverse().map((x) => `${x},${bottom(x)}`)].join(" ")
                                return <polygon key={layer} className="net-band" points={points} fill={layer === 3 ? "var(--net-other)" : `var(--net-${layer + 1})`} />
                            })}
                            <line className="net-cursor" x1="420" x2="420" y1="0" y2={height} />
                        </svg>
                        <div className="net-readout" style={{ left: 250 }}>
                            <div className="net-readout-head">12:04:31</div>
                            <div className="net-readout-row strong"><span>total</span><span>12.4 Mbps</span></div>
                            {streams.slice(0, 3).map(([name], index) => <div key={name} className="net-readout-row"><span className="net-key" style={{ background: `var(--net-${index + 1})` }} /><span className="net-name">{name}</span><span>{[6.8, 3.4, 0.4][index]}</span></div>)}
                        </div>
                    </div>
                </figure>
                {!mobile && <figure className="net-chart">
                    <figcaption>Latency</figcaption>
                    <div className="net-plot" style={{ height }}>
                        <svg viewBox={`0 0 400 ${height}`} preserveAspectRatio="none" width="100%" height={height}>
                            <g className="net-grid"><line x1="0" x2="400" y1="40" y2="40" /><line x1="0" x2="400" y1="90" y2="90" /></g>
                            <polyline className="net-latency" points={Array.from({ length: 21 }, (_, index) => `${index * 19},${80 - 30 * Math.sin(index / 3) - (index === 14 ? 40 : 0)}`).join(" ")} />
                            <circle className="net-latency-end" cx="380" cy={80 - 30 * Math.sin(20 / 3)} r="4" />
                        </svg>
                    </div>
                </figure>}
            </div>
            <div className="net-table">
                <h4>Streams <span className="dim">· who uses the link</span></h4>
                <table className="net-streams">
                    <thead><tr><th className="net-col-on">on</th><th>stream</th><th className="net-col-rate">Mbps</th><th className="net-col-drops">drop/s</th><th className="net-col-priority">priority</th><th className="net-col-gear" /></tr></thead>
                    <tbody>
                        {streams.map(([name, type, rate, slot], index) => (
                            <tr key={name} className={index === 3 ? "paused" : ""}>
                                <td className="net-col-on"><Toggle value={index !== 3} onChange={noop} /></td>
                                <td><span className="net-swatch" style={{ background: `var(--net-${slot})` }} /><span className="net-stream-name">{name}</span><span className="net-stream-tags">{type}</span></td>
                                <td className="net-col-rate"><span className="net-rate">{rate.toFixed(1)}</span><span className="net-heat" style={{ width: `${(rate / 6.1) * 100}%`, background: `color-mix(in oklab, var(--net-heat-hot) ${Math.round((rate / 6.1) * 100)}%, var(--net-heat-cool))` }} /></td>
                                <td className={`net-col-drops ${index === 1 ? "dropping" : ""}`}>{index === 1 ? "3.0" : "0"}</td>
                                <td className="net-col-priority"><span className={`net-priority ${index === 0 ? "set" : ""}`}><button type="button" className="net-step">−</button><span className="net-priority-value">{index === 0 ? "high" : "auto"}</span><button type="button" className="net-step" disabled={index === 0}>+</button></span></td>
                                <td className="net-col-gear"><button type="button" className={`net-icon-button ${index === 0 ? "set" : ""}`}><Icon name="settings" size={14} /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    )
}

function OverlaysSection({ mobile }: { mobile: boolean }) {
    const commands = [["Panel", "Show the 3D view", "", []], ["Drive", "Stop now", "", ["Space"]], ["Arm", "Execute the plan", "plan first", []], ["View", "Top-down view", "", ["T"]]] as const
    return (
        <div className={`tt-grid ${mobile ? "" : "two"}`}>
            <div className="lv-overlay tt-contained">
                <Card padded={false} className="palette" role="dialog">
                    <div className="palette-search"><Icon name="search" size={16} /><input className="palette-input" value="st" readOnly /><Kbd className="lv-kbd">Esc</Kbd></div>
                    <div className="palette-list">
                        {commands.map(([group, label, blocked, keys], index) => (
                            <button type="button" key={label} className={`palette-item ${index === 0 ? "on" : ""} ${index === 1 ? "danger" : ""} ${blocked ? "blocked" : ""}`}>
                                <span className="palette-group">{group}</span><span className="palette-label">{label}</span>{blocked && <span className="palette-hint">{blocked}</span>}{keys.map((key) => <Kbd key={key} className="lv-kbd">{key}</Kbd>)}
                            </button>
                        ))}
                    </div>
                    <div className="palette-foot"><span><Kbd className="lv-kbd">↑</Kbd><Kbd className="lv-kbd">↓</Kbd> pick</span><span><Kbd className="lv-kbd">Enter</Kbd> run</span><span><Kbd className="lv-kbd">Space</Kbd> stops, always</span></div>
                </Card>
            </div>
            <div className="tt-side">
                <Card padded={false} className="scene-menu tt-static">
                    <div className="scene-menu-where">at 1.20, -0.40 in world</div>
                    <button type="button" className="scene-menu-item">Go here</button>
                    <button type="button" className="scene-menu-item">Name this location</button>
                    <button type="button" className="scene-menu-item" disabled>Pick this object</button>
                    <div className="scene-menu-edit"><TextInput value="charging dock" onChange={noop} /><Button size="sm" variant="primary">Save</Button></div>
                </Card>
                {!mobile && <Card padded className="tt-static shortcut-help">
                    <div className="help-head"><Heading level={3}>Keyboard</Heading><span className="hint">Wheeled keys</span></div>
                    <div className="help-groups"><section className="help-group"><dl>{[["W", "forward"], ["A", "turn left"], ["Space", "stop"]].map(([key, what]) => <div key={key} className="help-row"><dt><Kbd className="lv-kbd">{key}</Kbd></dt><dd>{what}</dd></div>)}</dl></section></div>
                </Card>}
                <Card className="scene-note tt-static">Saved “charging dock”</Card>
                <div className="tt-row">
                    <div className="action-bar tt-static">
                        <Button className="dr-btn--icon action-bar-toggle" aria-label="Hide the action bar"><Icon name="chevron-left" size={14} /></Button>
                        <div className="action-bar-scroll">
                            <span className="action-button-wrap"><Button className="action-button running">Dock</Button></span>
                            <span className="action-button-wrap"><Button className="action-button">Sit</Button><Button className="dr-btn--icon action-button-remove" aria-label="Remove"><Icon name="close" size={12} /></Button></span>
                            <span className="action-button-wrap"><Button className="action-button-remove confirm">Remove?</Button></span>
                            <Button className="action-button add">+ Add</Button>
                        </div>
                    </div>
                    <button type="button" className="action-result ok">dock: done</button>
                    <button type="button" className="action-result bad">sit: exit 1</button>
                </div>
            </div>
        </div>
    )
}

function ArmSection({ mobile }: { mobile: boolean }) {
    const joints: [string, number][] = [["joint1", 0.12], ["joint2", -0.84], ["joint3", 1.31], ["joint4", 0]]
    const poses = [["home", "#30a46c"], ["ready", ""], ["drop", "#3e63dd"]] // theme-ok: theme test's fixed sample data (stands in for robot data)
    return (
        <div className={`tt-grid ${mobile ? "" : "two"}`}>
            <Frame title="Arm" zone="right" className="arm-panel">
                {joints.map(([name, value], index) => (
                    <div key={name} className={`joint-row ${index === 1 ? "jogging" : ""}`}>
                        <span className="joint-name">{name}</span>
                        <Button size="sm" className="hold-button">−</Button>
                        <Slider className="joint-slider" min={-3.14} max={3.14} step={0.01} value={value} onChange={noop} />
                        <Button size="sm" className="hold-button" pressed={index === 1}>+</Button>
                        <span className="joint-value">{value.toFixed(2)}</span>
                    </div>
                ))}
                <div className="ee-grid">{["x", "y", "z", "yaw"].map((axis) => <div key={axis} className="ee-axis"><span className="ee-name">{axis}</span><Button size="sm" className="hold-button">−</Button><Button size="sm" className="hold-button">+</Button></div>)}</div>
                <div className="gripper-row"><span className="field-label">Gripper</span><Slider min={0} max={1} step={0.05} value={0.6} format={() => "60% open"} onChange={noop} /></div>
                <div className="joint-section">
                    <div className="joint-pick-row"><span className="joint-chip"><span className="joint-chip-text">joint2 · -0.84</span></span><Button className="joint-jog-button">▲</Button><Button className="joint-jog-button">▼</Button></div>
                </div>
            </Frame>
            <Frame title="Planner" zone="right" className="manip-panel">
                <div className="manip-status"><Badge tone="ok" dot>ready</Badge><Badge tone="warn">target unreachable</Badge><span className="dim">plan: 2.1 s</span></div>
                <div className="saved-poses">
                    <div className="button-row">
                        {poses.map(([name, color], index) => (
                            <span key={name} className="saved-pose-slot">
                                {index === 0 && <span className="saved-pose-hint">click to go</span>}
                                <Button className={`saved-pose ${index === 2 ? "running" : ""}`} style={color ? { background: color, borderColor: color, color: "#fff" } : undefined}>{name}</Button>{/* theme-ok: theme test's fixed sample data (stands in for robot data) */}
                            </span>
                        ))}
                    </div>
                </div>
                <div className="pose-editor">
                    <input className="pose-name" value="drop" readOnly />
                    <div className="pose-swatches">
                        {["#e5484d", "#f76b15", "#ffc53d", "#30a46c", "#12a594", "#3e63dd", "#8e4ec6", "#d6409f", "#8b8d98" /* theme-ok: theme test's fixed sample data (stands in for robot data) */].map((color, index) => <button type="button" key={color} className={`pose-swatch ${index === 5 ? "on" : ""}`} style={{ background: color }} />)}
                        <input type="color" className="pose-color" value="#3e63dd" onChange={noop} />{/* theme-ok: theme test's fixed sample data (stands in for robot data) */}
                    </div>
                </div>
                <div className="button-row manip-actions"><Button variant="primary">Plan</Button><Button>Execute</Button><Button variant="danger">Stop</Button></div>
                <div className="manip-joints"><div className="joint-row"><span className="joint-name">joint1</span><Slider className="joint-slider" min={-3} max={3} step={0.01} value={0.5} onChange={noop} /><span className="joint-value">0.50</span></div></div>
            </Frame>
            {!mobile && <div className="tt-row">
                <div className="joint-hud"><span className="joint-chip"><span className="joint-chip-text">joint3 · 1.31 rad</span></span><Button className="joint-jog-button" pressed>▲</Button><Button className="joint-jog-button">▼</Button></div>
                <div className="dock-joint moving"><span className="joint-chip"><span className="joint-chip-text">gripper · 0.60</span></span><Button className="joint-control-toggle" pressed><Icon name="arm" size={14} />Joint control</Button></div>
            </div>}
        </div>
    )
}

function DrawerSection({ mobile }: { mobile: boolean }) {
    return (
        <div className="tt-fill tt-drawer-stage">
            <div className="ws-empty-add">
                <button type="button" className="ws-empty-card"><b>Add a panel</b><span>Camera, 3D view, map or plot: they're under Settings.</span></button>
                <svg className="ws-empty-arrow" viewBox="0 0 520 330" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
                    <defs><marker id="tt-arrow-head" markerWidth="12" markerHeight="12" refX="7" refY="6" orient="auto"><path d="M0 0L12 6 0 12z" /></marker></defs>
                    <path d="M40 10 C 220 30, 420 100, 470 300" markerEnd="url(#tt-arrow-head)" />
                </svg>
            </div>
            <div className="drawer-scrim tt-scrim" />
            <aside className="settings-drawer left tt-drawer" aria-label="Add a panel">
                <h3 className="drawer-head">Click or drag a panel</h3>
                <div className="panel-thumbs">
                    {PANEL_KINDS.slice(0, mobile ? 3 : 4).map(({ kind, title, icon }, index) => (
                        <button type="button" key={kind} className="panel-thumb">
                            {index === 0 && <span className="count-badge">2</span>}
                            <span className={`panel-thumb-pic thumb-${kind}`}><Icon name={icon} size={30} /></span>
                            <span className="panel-thumb-title">{title}</span>
                        </button>
                    ))}
                </div>
            </aside>
            {!mobile && <div className="drop-zones tt-drop">
                <button type="button" className="drop-zone on" style={{ left: 16, top: 16, width: 200, bottom: 16 }}><span className="drop-zone-title">Left rail</span><span className="drop-zone-about">beside the main view</span></button>
                <button type="button" className="drop-zone" style={{ left: 232, top: 16, right: 16, bottom: 16 }}><span className="drop-zone-title">Main view</span><span className="drop-zone-about">swap it in</span></button>
                <div className="drop-hint">Where should the camera go? <span className="dim">Esc to cancel</span></div>
            </div>}
        </div>
    )
}

function NoticesSection() {
    return (
        <div className="tt-grid">
            <div className="tt-side tt-pad">
                <div className="tt-empty-layer"><EmptyState layer variant="notice" title="Nothing is running" message="Start a blueprint in Desktop, or open a recording." label="dimos" actions={<Button variant="primary">Open Desktop</Button>} /></div>
                <div className="tt-empty-layer"><EmptyState layer variant="notice" tone="warn" title="No robot type" message="Pick one in Settings so the keys drive the right way." /></div>
                <Card padded={false} className="steam-banner tt-static"><Icon name="gamepad" size={18} /><span className="steam-text"><span>Steam Deck: use the trackpads as sticks</span><span className="steam-result tone-warn">Steam Input is on: turn it off for this page</span></span><Button className="dr-btn--icon icon-button" aria-label="Dismiss"><Icon name="close" size={13} /></Button></Card>
                <Card glass padded={false} className="dr-mono stats-overlay tt-static">frame 6.1 ms · 48k pts · 30 fps</Card>
                <div className="view-unavailable dr-card tt-static"><Icon name="warn" size={14} />3D view: this browser couldn't start WebGL</div>
            </div>
        </div>
    )
}

function MiscSection({ mobile }: { mobile: boolean }) {
    return (
        <div className={`tt-grid ${mobile ? "" : "two"}`}>
            <Frame title="Camera" zone="stage" className="camera-video" bodyClass="camera-body">
                <div className="scene-waiting"><div className="drive-hint">
                    <p className="drive-hint-waiting">Waiting for a camera on the bus…</p>
                    <div className="drive-hint-controls">
                        <div className="drive-hint-keys">
                            <div><span className="key arrow">W</span></div>
                            <div><span className="key arrow">A</span><span className="key arrow">S</span><span className="key arrow">D</span></div>
                            <span className="key shift wide">⇧ Shift <span className="dim">fast</span></span>
                        </div>
                        <p><b>WASD</b> drives, Space stops</p>
                    </div>
                </div></div>
            </Frame>
            <div className="tt-side">
                <div className="g2g-window tt-static" style={{ width: 300 }}>
                    <div className="g2g-window-head">Glass to glass<Button size="sm" className="dr-btn--icon"><Icon name="close" size={12} /></Button></div>
                    <div className="g2g"><p className="g2g-intro">Point a camera at this code.</p><svg className="g2g-code" width="72" height="72" viewBox="0 0 9 9">{Array.from({ length: 81 }, (_, index) => (index * 7) % 3 === 0 ? <rect key={index} x={index % 9} y={Math.floor(index / 9)} width="1" height="1" fill="#000" /> : null)}</svg><p className="g2g-warning">The picture is too dark to read.</p></div>{/* theme-ok: theme test's fixed sample data (stands in for robot data) */}
                    <div className="g2g-window-resize" />
                </div>
                <div className="boot-shell tt-static tt-boot"><div className="boot-shell-stage">Loading the 3D view…<span className="boot-shell-hint">the keys already drive</span></div></div>
            </div>
        </div>
    )
}

function PhoneSection() {
    return (
        <div className="tt-phone-stage">
            <Frame title="Camera" zone="stage" headless info="640×480 · 30 fps" className="camera-video" bodyClass="camera-body" tools={<CameraTools fill={false} />}>
                <Drawn draw={drawCamera} className="camera-media" />
            </Frame>
            <PhoneHud halted />
        </div>
    )
}

const SECTIONS: { name: string; title: string; render: (mobile: boolean) => ReactNode }[] = [
    { name: "bar", title: "The bar (desktop) / top corners and sticks (phone)", render: (mobile) => mobile ? <PhoneBarSection /> : <BarSection /> },
    { name: "scene", title: "3D view", render: (mobile) => <SceneSection mobile={mobile} /> },
    { name: "camera", title: "Cameras", render: (mobile) => <CameraSection mobile={mobile} /> },
    { name: "map", title: "2D map", render: () => <MapSection /> },
    { name: "plot", title: "Plot", render: (mobile) => <PlotSection mobile={mobile} /> },
    { name: "panels", title: "Panels: status, TF, layers, snapshots", render: (mobile) => <PanelsSection mobile={mobile} /> },
    { name: "settings", title: "The Settings panel", render: () => <SettingsSection /> },
    { name: "controls", title: "Point styles, tabs, fields, text tones, buttons, badges", render: () => <ControlsSection /> },
    { name: "network", title: "Network", render: (mobile) => <NetworkSection mobile={mobile} /> },
    { name: "overlays", title: "Palette, menus, action bar", render: (mobile) => <OverlaysSection mobile={mobile} /> },
    { name: "arm", title: "Arm and planner", render: (mobile) => <ArmSection mobile={mobile} /> },
    { name: "drawer", title: "Settings drawer, drop zones, empty main view", render: (mobile) => <DrawerSection mobile={mobile} /> },
    { name: "notices", title: "First-run notices, banners, stats, WebGL unavailable", render: () => <NoticesSection /> },
    { name: "misc", title: "Drive hint in an empty camera, glass-to-glass window, boot shell", render: (mobile) => <MiscSection mobile={mobile} /> },
    { name: "phone", title: "Phone main view: headless camera, disengaged sticks", render: () => <PhoneSection /> },
]

/** html[data-theme-test-ready="1"] once the fonts are in and a few frames have drawn (the 3D view renders on its own
 * frame loop, the canvases on their first resize): the shooter waits for it. */
function useReadyFlag() {
    useEffect(() => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
        document.fonts.ready.then(async () => {
            for (let count = 0; count < 4; count++) {
                await frame()
            }
            document.documentElement.dataset.themeTestReady = "1"
        })
    }, [])
}

function ThemeTest() {
    useReadyFlag()
    const mobile = useMobile()
    const only = new URLSearchParams(location.search).get("section")
    const shown = only ? SECTIONS.filter((section) => section.name === only) : SECTIONS
    return (
        <div className={`tt-page ${only ? "tt-one" : ""}`}>
            {!only && <p className="tt-index">Sections: {SECTIONS.map((section) => <a key={section.name} href={`?section=${section.name}`}>{section.name}</a>)}</p>}
            {shown.length === 0 && <p className="tt-index">No section "{only}".</p>}
            {shown.map((section) => (
                <section key={section.name} className="tt-section" data-section={section.name}>
                    {!only && <h2 className="tt-title">{section.name} · {section.title}</h2>}
                    <div className={`app ${mobile ? "mobile" : "desktop"} tt-app`}>{section.render(mobile)}</div>
                </section>
            ))}
        </div>
    )
}

// no backend: the app's real code isn't started (no ViewerApp, no transport), so nothing here calls out
createRoot(document.getElementById("root")!).render(
    <AppProvider url={false}>
        <ThemeTest />
    </AppProvider>,
)
