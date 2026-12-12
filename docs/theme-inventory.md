# Theme inventory

Where this app's frontend (`frontend/`) gets its colors, gradients, shadows, radii and fonts, before Desktop's theme
system changes. Every visual value is one of:

- **(a)** reads a Desktop theme var (named; `curl -s localhost:5555/theme.css` lists them). A `*` marks one of this
  app's own vars, which is itself built from Desktop vars where it's defined (`--lv-stop`, `--lv-bar`, `--record`,
  `--battery`, `--stick-white`, ...) or is layout only (`--lv-bar-h`, `--dim-inset-*`, `--hud-center`, `--stick`).
- **(b)** hardcoded, but should come from the theme (the proposed token is given; "new:" names a group the new
  variable format has and today's theme.css doesn't).
- **(c)** legitimately fixed: data colors (a message's own color, a colormap, a user's pick), a picture, a
  machine-readable code, a shape (a circle's 50 %), a debug-only view.

Counts are per site: an (a) row is one CSS line (or one TS call) that reads theme vars; a (b) or (c) row is one
line holding hardcoded values (several values on one line are one row).

Shared controls (Button, Card, Field, Select, Slider, Toggle, Segmented, Tabs, Badge, Kbd, Modal, EmptyState,
Disclosure, ThumbStick, the 3D view's `.dr-scene-label`s and view cube) are dimos-react's (pinned in
`frontend/deno.json`); their CSS is dimos-react's own and reads Desktop's tokens. This file covers what this repo
sets on top of them.

## Theme test page

`frontend/theme-test.html` (built to `dist/theme-test.html`, served at `/apps/<name>/theme-test.html`) shows every
major piece below with fixed sample data and no backend, robot or network (the app's `ViewerApp` and transport are
never started). `?skin=<id>` picks the skin before the first paint (and saves it as Desktop's choice,
`localStorage["portal.theme"]`); `?section=<name>` shows one section alone, filling the window. Motion is off on that
page only. Once everything is drawn (fonts, canvases, the 3D view) it sets `html[data-theme-test-ready="1"]`, which the
shooter waits for. The panels are the app's own markup and classes (`ui/Panel.tsx`'s frame, `styles.css`), the controls
dimos-react's, the 3D view dimos-react's `Viewer` with this app's layer colors, the map drawn with `ui/MapPanel.tsx`'s
`themePalette()` and the plot with `ui/PlotPanel.tsx`'s own `drawPlot()` / `readTheme()` (exported for the page).

| section | what it shows |
|---|---|
| `bar` | desktop: the bar along the bottom (STOP, Go to, gamepad, link chip ok / warn / bad, TF and CPU chips, Record idle / recording, battery ok / warn / bad / charging / stale, Settings with badge), the disengaged banner, drive keys and readout; phone: the top corners, chips, speed steppers, thumb sticks, STOP, FAST |
| `scene` | the 3D view panel: point cloud (memworld by height), odometry trail, path, TF links and axes, robot box, camera frustum, arm planner target / preview / obstacle, frame and note labels, view controls, TF footnote, planning note |
| `camera` | two camera panels (tabs on / depth / gone, Fit / Fill, quality gear), a stalled and a take-over overlay, the depth ramp, the quality menu, a waiting placeholder |
| `map` | the 2D map (grid, costs, walls, unknown, lidar heat patch, trail, robot, scale bar), its controls, problem note, Recenter, opened settings |
| `plot` | a floating plot panel: legend (one off), stats, grid, mark line, readout; on a desktop also the series picker, series settings and the empty state |
| `panels` | Status, Transforms (highlighted / stale / flagged frames), Layers (cloud controls, gradients), Snapshots (floating), a collapsed panel |
| `settings` | the Settings panel: grouped cards, speed steppers, toggles, segmented, slider, select, a disclosure |
| `controls` | point-style cards, tabs, robot type with its icon, a text field, text tones (hint, link, warning, ok, problem), button variants, badges |
| `network` | the Network panel: tiles, throughput bands (`--net-*`), readout, latency line, streams table with heat bars and priority steppers |
| `overlays` | the command palette, the 3D right-click menu, the shortcut list, a scene note, the action bar and its results |
| `arm` | the arm panel (joints, jog, end effector, gripper, joint chip), the planner (status, saved poses in user colors, pose editor), the joint HUD |
| `drawer` | the settings drawer's panel thumbnails over the scrim, drop zones and hint, the empty main view's "Add a panel" and arrow |
| `notices` | first-run notices (info, warn), the Steam Deck banner, the stats overlay, WebGL unavailable |
| `misc` | the drive hint in an empty camera, the glass-to-glass window, the boot shell |
| `phone` | a phone's headless main camera with its floating tools, and the disengaged pill over the sticks |

## (a) Reads a Desktop theme var

### Outside styles.css

| where | reads |
|---|---|
| [frontend/index.html:10](../frontend/index.html#L10) first-paint background | `--bg` (fallback `#05070d` until /theme.css loads) |
| [App.tsx:59](../frontend/src/App.tsx#L59) `<meta name="theme-color">` | `--bg` |
| [App.tsx:60](../frontend/src/App.tsx#L60) `viewer.setTheme()` (dimos-react `Viewer`) | grid `--scene-grid-major` / `--border`, `--scene-grid` / `--surface`; fog and splat background `--scene-bg` / `--bg`; dark or light from `color-scheme` |
| [ui/MapPanel.tsx:300](../frontend/src/ui/MapPanel.tsx#L300) `themePalette()` background | `--scene-bg`, `--bg` (fallback `#05070d`) |
| [ui/MapPanel.tsx:301](../frontend/src/ui/MapPanel.tsx#L301) map ink, walls, costs, trail | `--fg`, `--muted-fg`, `--primary` (fallbacks `#e6eaf2`, `#848b9b`, `#7cc8ec`) |
| [ui/MapPanel.tsx:310](../frontend/src/ui/MapPanel.tsx#L310) robot arrow | `--warn` (fallback `#e8bf6a`) |
| [ui/PlotPanel.tsx:282](../frontend/src/ui/PlotPanel.tsx#L282) `readTheme()`: plot text, grid, background, font | `--fg`, `--muted-fg`, `--border`, `--card`, `--mono` |
| [core/snapshots.ts:74](../frontend/src/core/snapshots.ts#L74) snapshot background | `--scene-bg`, `--bg` |
| [core/agent.ts:364](../frontend/src/core/agent.ts#L364) annotated snapshot background | `themeColors()` `--scene-bg` / `--bg` |
| [ui/NetworkPanel.tsx:46](../frontend/src/ui/NetworkPanel.tsx#L46) stream colors | `--net-1..7`*, `--net-other`* |
| [ui/NetworkPanel.tsx:172](../frontend/src/ui/NetworkPanel.tsx#L172) heat bar | `--net-heat-hot`*, `--net-heat-cool`* |
| [ui/NetworkPanel.tsx:486](../frontend/src/ui/NetworkPanel.tsx#L486) throughput bands | `--net-other`* |
| [layers/tfFrames.tsx:73](../frontend/src/layers/tfFrames.tsx#L73) flagged frame label | `--warn` |
| [ui/armShading.ts:30](../frontend/src/ui/armShading.ts#L30) shading preview backdrop | `--scrim` |
| [ui/armShading.ts:32](../frontend/src/ui/armShading.ts#L32) its frame | `--radius` |
| [ui/armShading.ts:36](../frontend/src/ui/armShading.ts#L36) its label | `--display`, `--mono`, `--fg` |
| [styles.css:28](../frontend/src/styles.css#L28) square corners in a square skin | `html[data-dr-square]` (dimos-react sets it from `--radius-lg`) |

### styles.css, by component

#### Page base: scrollbars, body, text helpers (styles.css 1-43)

| line | reads |
|---|---|
| [7](../frontend/src/styles.css#L7) `--lv-stop: var(--close-red, var(--danger));` | `--close-red` `--danger` |
| [8](../frontend/src/styles.css#L8) `--lv-stop-hover: var(--close-red-hover, var(--lv-stop));` | `--close-red-hover` `--lv-stop`* |
| [10](../frontend/src/styles.css#L10) `--lv-over-video: color-mix(in srgb, var(--fg) 55%, transparent);` | `--fg` |
| [14](../frontend/src/styles.css#L14) `--lv-bar: color-mix(in srgb, var(--card) 92%, transparent);` | `--card` |
| [19](../frontend/src/styles.css#L19) `*:hover` | `--fg` |
| [22](../frontend/src/styles.css#L22) `*:hover::-webkit-scrollbar-thumb` | `--fg` |
| [26](../frontend/src/styles.css#L26) `code` | `--mono` `--cyan` |
| [31](../frontend/src/styles.css#L31) `body, body.dr-body` | `--bg` `--hud` `--sans` |
| [37](../frontend/src/styles.css#L37) `.empty, .hint` | `--muted-fg` |
| [38](../frontend/src/styles.css#L38) `.problem` | `--danger` |
| [39](../frontend/src/styles.css#L39) `.dim` | `--muted-fg` |

#### Bar chips, battery, Record (ui/BarChips.tsx, ui/RecordControl.tsx)

| line | reads |
|---|---|
| [46](../frontend/src/styles.css#L46) `.bar-chip` | `--sans` |
| [47](../frontend/src/styles.css#L47) `color: var(--fg); border: 1px solid var(--border); border-radius: var(` | `--fg` `--border` `--radius-pill` `--surface` |
| [48](../frontend/src/styles.css#L48) `.bar-value` | `--mono` |
| [49](../frontend/src/styles.css#L49) `.bar-dot` | `--muted-fg` |
| [50](../frontend/src/styles.css#L50) `.bar-chip.tone-ok .bar-dot` | `--ok` `--ok-line` |
| [51](../frontend/src/styles.css#L51) `.bar-chip.tone-ok svg` | `--ok` |
| [52](../frontend/src/styles.css#L52) `.bar-chip.tone-warn` | `--warn-line` |
| [53](../frontend/src/styles.css#L53) `.bar-chip.tone-warn .bar-dot` | `--warn` |
| [54](../frontend/src/styles.css#L54) `.bar-chip.tone-warn svg` | `--warn` |
| [55](../frontend/src/styles.css#L55) `.bar-chip.tone-bad` | `--lv-stop`* `--card` |
| [56](../frontend/src/styles.css#L56) `.bar-chip.tone-bad .bar-dot` | `--lv-stop`* |
| [58](../frontend/src/styles.css#L58) `.bar-battery` | `--ok` |
| [59](../frontend/src/styles.css#L59) `.bar-battery.battery-warn` | `--warn` `--warn-line` |
| [60](../frontend/src/styles.css#L60) `.bar-battery.battery-bad` | `--lv-stop`* |
| [61](../frontend/src/styles.css#L61) `.bar-battery.battery-stale` | `--muted-fg` |
| [62](../frontend/src/styles.css#L62) `.bar-battery .battery-icon` | `--battery`* |
| [63](../frontend/src/styles.css#L63) `.bar-battery .battery-fill` | `--battery`* |
| [64](../frontend/src/styles.css#L64) `.bar-battery .battery-bolt` | `--fg` `--card` |
| [67](../frontend/src/styles.css#L67) `.bar-button:hover` | `--hover` |
| [69](../frontend/src/styles.css#L69) `.lv-kbd` | `--mono` |
| [75](../frontend/src/styles.css#L75) `--record: var(--close-red, #ef5350); }` | `--close-red` |
| [78](../frontend/src/styles.css#L78) `.record-toggle.recording .record-dot` | `--record`* |
| [83](../frontend/src/styles.css#L83) `.record-split` | `--record`* `--radius` |
| [85](../frontend/src/styles.css#L85) `.record-control .record-split > .record-toggle` | `--record`* |
| [86](../frontend/src/styles.css#L86) `.record-control .record-split > .record-more` | `--record`* |
| [87](../frontend/src/styles.css#L87) `.record-control .record-split > .dr-btn:hover:not(:disabled), .record-` | `--record`* |
| [88](../frontend/src/styles.css#L88) `.record-control .record-split > .dr-btn:focus-visible` | `--record`* |
| [92](../frontend/src/styles.css#L92) `@keyframes record-pulse` | `--record`* |
| [96](../frontend/src/styles.css#L96) `.record-now` | `--danger` `--radius` |
| [97](../frontend/src/styles.css#L97) `background: color-mix(in srgb, var(--danger) 10%, transparent); font-s` | `--danger` |
| [100](../frontend/src/styles.css#L100) `.record-path` | `--mono` |
| [103](../frontend/src/styles.css#L103) `.warn-text` | `--warn` |
| [107](../frontend/src/styles.css#L107) `.stream-rate` | `--muted-fg` |
| [109](../frontend/src/styles.css#L109) `font: 600 12px var(--sans); color: var(--muted-fg); cursor: pointer; }` | `--sans` `--muted-fg` |
| [112](../frontend/src/styles.css#L112) `.advanced-toggle:hover` | `--fg` |
| [113](../frontend/src/styles.css#L113) `.record-advanced` | `--border` |
| [115](../frontend/src/styles.css#L115) `.record-topics` | `--border` `--radius` |
| [117](../frontend/src/styles.css#L117) `.record-topic.legend` | `--muted-fg` `--border` |
| [118](../frontend/src/styles.css#L118) `.record-topic.off .topic-name` | `--muted-fg` |
| [119](../frontend/src/styles.css#L119) `.record-topic .topic-type` | `--sans` `--muted-fg` |
| [122](../frontend/src/styles.css#L122) `.record-options` | `--lv-bar-h`* `--dim-inset-bottom`* `--dim-inset-right`* |
| [123](../frontend/src/styles.css#L123) `max-height: calc(100vh - var(--lv-bar-h) - 24px - var(--dim-inset-bott` | `--lv-bar-h`* `--dim-inset-bottom`* `--shadow-lg` |

#### Workspace and the panel frame (ui/Workspace.tsx, ui/Panel.tsx)

| line | reads |
|---|---|
| [133](../frontend/src/styles.css#L133) `.lv-panel` | `--fg` |
| [134](../frontend/src/styles.css#L134) `background: var(--card); border: 0 solid var(--border); border-radius:` | `--card` `--border` |
| [135](../frontend/src/styles.css#L135) `.lv-panel.zone-stage` | `--scene-bg` `--bg` |
| [139](../frontend/src/styles.css#L139) `.lv-panel.zone-float` | `--border-strong` `--radius-lg` `--shadow-lg` |
| [142](../frontend/src/styles.css#L142) `.lv-panel.dragging` | `--shadow-lg` `--primary` |
| [146](../frontend/src/styles.css#L146) `background: linear-gradient(color-mix(in srgb, var(--fg) 13%, transpar` | `--fg` `--backdrop` `--card` |
| [147](../frontend/src/styles.css#L147) `border-bottom: 1px solid var(--border-strong); }` | `--border-strong` |
| [150](../frontend/src/styles.css#L150) `.panel-head` | `--border-strong` |
| [152](../frontend/src/styles.css#L152) `.panel-head::before` | `--radius-lg` |
| [153](../frontend/src/styles.css#L153) `background: color-mix(in srgb, var(--primary) 70%, transparent); borde` | `--primary` `--radius-lg` |
| [155](../frontend/src/styles.css#L155) `.lv-panel.zone-left > .panel-head, .lv-panel.zone-right > .panel-head` | `--border-strong` |
| [157](../frontend/src/styles.css#L157) `.panel-title` | `--sans` `--fg` |
| [158](../frontend/src/styles.css#L158) `.panel-title svg` | `--muted-fg` |
| [159](../frontend/src/styles.css#L159) `.zone-stage > .panel-head .panel-title svg` | `--primary` |
| [160](../frontend/src/styles.css#L160) `.panel-info` | `--mono` `--muted-fg` |
| [166](../frontend/src/styles.css#L166) `.panel-action.dr-btn--icon.icon-button, .panel-cog.dr-btn--icon.icon-b` | `--muted-fg` |
| [167](../frontend/src/styles.css#L167) `.panel-action.dr-btn--icon.icon-button:hover:not(:disabled), .panel-co` | `--fg` `--hover` `--border` |
| [168](../frontend/src/styles.css#L168) `.has-issues > .panel-head .panel-info` | `--warn` |
| [171](../frontend/src/styles.css#L171) `background: color-mix(in srgb, var(--card) 80%, transparent); border-b` | `--card` `--hair` |
| [188](../frontend/src/styles.css#L188) `.panel-resize.se::before, .panel-resize.sw::before` | `--lv-over-video`* |
| [189](../frontend/src/styles.css#L189) `.panel-resize.se::before` | `--lv-over-video`* |
| [190](../frontend/src/styles.css#L190) `.panel-resize.sw::before` | `--lv-over-video`* |
| [191](../frontend/src/styles.css#L191) `.panel-resize:hover::before` | `--fg` |
| [196](../frontend/src/styles.css#L196) `.ws-splitter::after, .ws-rail-edge::after` | `--primary` |
| [201](../frontend/src/styles.css#L201) `.ws-drop-preview` | `--primary` `--radius-lg` |
| [202](../frontend/src/styles.css#L202) `background: color-mix(in srgb, var(--primary) 12%, transparent); trans` | `--primary` |
| [203](../frontend/src/styles.css#L203) `.ws-drop-preview.zone-float` | `--primary` |
| [204](../frontend/src/styles.css#L204) `.ws-stage-target` | `--border-strong` |
| [205](../frontend/src/styles.css#L205) `border-radius: var(--radius-lg); background: color-mix(in srgb, var(--` | `--radius-lg` `--bg` `--sans` `--muted-fg` |
| [206](../frontend/src/styles.css#L206) `.ws-stage-target.on` | `--primary` `--fg` |
| [207](../frontend/src/styles.css#L207) `.ws-edge-hint` | `--primary` |
| [208](../frontend/src/styles.css#L208) `.ws-edge-hint.on` | `--primary` |
| [209](../frontend/src/styles.css#L209) `.ws-empty-stage` | `--border` |
| [210](../frontend/src/styles.css#L210) `.ws-empty-note` | `--muted-fg` |

#### Drive keys, readout, joint chip (ui/DriveHud.tsx DriveKeys, ui/JointControl.tsx; .action-dock rules are dead: no ActionDock.tsx)

| line | reads |
|---|---|
| [221](../frontend/src/styles.css#L221) `.action-dock` | `--dim-inset-bottom`* `--lv-bar-h`* |
| [222](../frontend/src/styles.css#L222) `padding: 0 calc(10px + var(--dim-inset-right)) 0 calc(10px + var(--dim` | `--dim-inset-right`* `--dim-inset-left`* `--lv-bar`* `--blur` `--border` |
| [230](../frontend/src/styles.css#L230) `.dock-more-menu` | `--shadow-md` |
| [236](../frontend/src/styles.css#L236) `.dock-drive` | `--radius` |
| [237](../frontend/src/styles.css#L237) `.dock-drive.moving` | `--primary` `--glow-accent` |
| [238](../frontend/src/styles.css#L238) `.dock-drive.halted` | `--lv-stop`* |
| [244](../frontend/src/styles.css#L244) `.dock-action[aria-pressed="true"]` | `--primary` |
| [246](../frontend/src/styles.css#L246) `.app .action-dock .dr-btn.dock-stop` | `--sans` |
| [247](../frontend/src/styles.css#L247) `color: var(--primary-fg); background: var(--lv-stop); border: 1px soli` | `--primary-fg` `--lv-stop`* |
| [248](../frontend/src/styles.css#L248) `.app .action-dock .dr-btn.dock-stop:hover` | `--lv-stop-hover`* |
| [249](../frontend/src/styles.css#L249) `.dock-stop .lv-kbd` | `--primary-fg` `--bg` |
| [253](../frontend/src/styles.css#L253) `.key` | `--mono` |
| [254](../frontend/src/styles.css#L254) `border: 1px solid var(--border); background: var(--card); color: var(-` | `--border` `--card` `--muted-fg` |
| [256](../frontend/src/styles.css#L256) `.key.down` | `--primary` `--primary-fg` |
| [258](../frontend/src/styles.css#L258) `.hud-readout` | `--mono` |
| [260](../frontend/src/styles.css#L260) `.drive-topic-chip` | `--muted-fg` |
| [262](../frontend/src/styles.css#L262) `.drive-topic-chip:hover, .drive-topic-chip:focus-visible, .drive-topic` | `--fg` `--border-strong` `--accent` |
| [263](../frontend/src/styles.css#L263) `.drive-topic-menu .quality-name` | `--mono` |
| [264](../frontend/src/styles.css#L264) `.drive-topic-custom` | `--border` |
| [265](../frontend/src/styles.css#L265) `.drive-topic-custom .dr-input` | `--mono` |
| [266](../frontend/src/styles.css#L266) `.drive-halt` | `--sans` `--lv-stop`* |
| [267](../frontend/src/styles.css#L267) `.drive-halt .reconnect-button` | `--fg` `--lv-stop`* |
| [270](../frontend/src/styles.css#L270) `min-height: 32px; padding: 0 14px; border-radius: 999px; border: 1px s` | `--lv-stop`* |
| [271](../frontend/src/styles.css#L271) `font: 700 12px var(--sans); color: var(--primary-fg); background: var(` | `--sans` `--primary-fg` `--lv-stop`* |
| [277](../frontend/src/styles.css#L277) `font: 11px var(--mono); font-variant-numeric: tabular-nums; color: var` | `--mono` `--fg` `--border` `--card` |
| [278](../frontend/src/styles.css#L278) `.joint-chip:focus-within, .joint-chip:hover` | `--border-strong` `--accent` |
| [279](../frontend/src/styles.css#L279) `.joint-chip.empty` | `--muted-fg` |
| [282](../frontend/src/styles.css#L282) `.dock-joint` | `--radius` |
| [283](../frontend/src/styles.css#L283) `.dock-joint.moving` | `--primary` `--glow-accent` |
| [288](../frontend/src/styles.css#L288) `.joint-section` | `--border` |
| [291](../frontend/src/styles.css#L291) `.joint-hud .joint-chip` | `--card` |
| [292](../frontend/src/styles.css#L292) `.app .joint-hud .joint-jog-button` | `--card` |
| [293](../frontend/src/styles.css#L293) `.joint-hud .joint-jog-button[aria-pressed="true"]` | `--primary-fg` `--primary` `--fg` `--lv-over-video`* |

#### Palette and shortcut list (ui/Overlays.tsx)

| line | reads |
|---|---|
| [297](../frontend/src/styles.css#L297) `background: color-mix(in srgb, var(--bg) 45%, transparent); backdrop-f` | `--bg` |
| [298](../frontend/src/styles.css#L298) `.palette, .shortcut-help` | `--shadow-lg` `--border-strong` |
| [299](../frontend/src/styles.css#L299) `.palette-search` | `--border` `--muted-fg` |
| [300](../frontend/src/styles.css#L300) `.palette-input` | `--fg` `--sans` |
| [302](../frontend/src/styles.css#L302) `.palette-empty` | `--muted-fg` |
| [303](../frontend/src/styles.css#L303) `.palette-item` | `--radius-sm` `--sans` `--fg` |
| [304](../frontend/src/styles.css#L304) `.palette-item.on` | `--sel` `--primary` |
| [305](../frontend/src/styles.css#L305) `.palette-item.danger .palette-label` | `--lv-stop`* |
| [307](../frontend/src/styles.css#L307) `.palette-group` | `--mono` `--label-case` `--muted-fg` |
| [309](../frontend/src/styles.css#L309) `.palette-hint` | `--mono` `--muted-fg` |
| [310](../frontend/src/styles.css#L310) `.palette-foot` | `--border` `--muted-fg` |
| [312](../frontend/src/styles.css#L312) `.help-head` | `--border` |
| [317](../frontend/src/styles.css#L317) `.help-row` | `--hair` |

#### 3D view: scene, snapshots, cloud menu, view controls, labels (ui/ScenePanel.tsx, ui/SnapshotGallery.tsx, ui/LayersPanel.tsx)

| line | reads |
|---|---|
| [322](../frontend/src/styles.css#L322) `.scene-slot > .panel-content` | `--card` `--scene-bg` `--bg` |
| [323](../frontend/src/styles.css#L323) `:root[data-dr-dark] .scene-slot > .panel-content` | `--card` `--scene-bg` `--bg` |
| [330](../frontend/src/styles.css#L330) `max-width: calc(100% - 24px); font: 12px var(--sans); color: var(--mut` | `--sans` `--muted-fg` `--shadow-md` |
| [333](../frontend/src/styles.css#L333) `.scene-rate` | `--mono` |
| [336](../frontend/src/styles.css#L336) `.scene-count` | `--mono` |
| [341](../frontend/src/styles.css#L341) `.snapshot-thumb` | `--border` `--radius-sm` `--card` |
| [343](../frontend/src/styles.css#L343) `.snapshot-thumb:hover` | `--accent` |
| [345](../frontend/src/styles.css#L345) `.snapshot-caption` | `--muted-fg` |
| [349](../frontend/src/styles.css#L349) `.cloud-menu` | `--shadow-md` |
| [350](../frontend/src/styles.css#L350) `.cloud-empty` | `--muted-fg` |
| [352](../frontend/src/styles.css#L352) `.cloud-row.on` | `--border` |
| [354](../frontend/src/styles.css#L354) `.cloud-name` | `--sans` `--fg` |
| [355](../frontend/src/styles.css#L355) `.cloud-rate` | `--mono` `--muted-fg` |
| [357](../frontend/src/styles.css#L357) `.cloud-presets` | `--border` |
| [358](../frontend/src/styles.css#L358) `.cloud-preset` | `--muted-fg` |
| [359](../frontend/src/styles.css#L359) `.cloud-preset + .cloud-preset` | `--border` |
| [360](../frontend/src/styles.css#L360) `.cloud-preset:hover, .cloud-preset:focus-visible` | `--fg` `--accent` |
| [361](../frontend/src/styles.css#L361) `.cloud-preset.on` | `--fg` `--accent` `--primary` |
| [364](../frontend/src/styles.css#L364) `.cloud-solid` | `--border` |
| [365](../frontend/src/styles.css#L365) `.cloud-size` | `--mono` `--muted-fg` |
| [373](../frontend/src/styles.css#L373) `.view-control` | `--shadow-md` `--card` |
| [375](../frontend/src/styles.css#L375) `display: flex; align-items: center; gap: 5px; padding: 3px 8px; border` | `--radius-sm` `--sans` `--warn` |
| [376](../frontend/src/styles.css#L376) `background: color-mix(in srgb, var(--card) 72%, transparent); backdrop` | `--card` |
| [383](../frontend/src/styles.css#L383) `.scene-label.frame-highlight` | `--primary-fg` `--primary` `--fg` |
| [385](../frontend/src/styles.css#L385) `.scene-label` | `--sans` `--fg` |
| [386](../frontend/src/styles.css#L386) `background: color-mix(in srgb, var(--card) 80%, transparent); border-l` | `--card` `--label-color`* `--primary` |
| [388](../frontend/src/styles.css#L388) `.dr-scene-label.tf-flagged` | `--warn` |
| [389](../frontend/src/styles.css#L389) `.frame-label` | `--muted-fg` |

#### Fields, layers list, drive settings, TF tree (ui/LayersPanel.tsx, ui/TfPanel.tsx)

| line | reads |
|---|---|
| [395](../frontend/src/styles.css#L395) `.field-label, .dr-field--inline > .dr-field-label` | `--muted-fg` |
| [400](../frontend/src/styles.css#L400) `.dr-slider-value` | `--mono` `--muted-fg` |
| [407](../frontend/src/styles.css#L407) `.gradient-swatch.on` | `--fg` |
| [411](../frontend/src/styles.css#L411) `.link` | `--primary` |
| [416](../frontend/src/styles.css#L416) `.layer-group-title:hover` | `--fg` |
| [419](../frontend/src/styles.css#L419) `.layer-row` | `--radius` |
| [421](../frontend/src/styles.css#L421) `.layer-subrows` | `--border` |
| [422](../frontend/src/styles.css#L422) `.layer-subrows-label` | `--mono` `--muted-fg` |
| [423](../frontend/src/styles.css#L423) `.layer-row:hover` | `--accent` |
| [430](../frontend/src/styles.css#L430) `.speed-stepper .speed-value` | `--mono` |
| [433](../frontend/src/styles.css#L433) `.topic-name` | `--mono` |
| [434](../frontend/src/styles.css#L434) `.topic-type` | `--muted-fg` |
| [435](../frontend/src/styles.css#L435) `.chevron` | `--muted-fg` |
| [437](../frontend/src/styles.css#L437) `.layer-status` | `--mono` `--muted-fg` |
| [438](../frontend/src/styles.css#L438) `.layer-status.problem` | `--warn` |
| [439](../frontend/src/styles.css#L439) `.layer-settings` | `--border` |
| [440](../frontend/src/styles.css#L440) `.other-topics summary` | `--muted-fg` |
| [441](../frontend/src/styles.css#L441) `.other-topic` | `--mono` |
| [452](../frontend/src/styles.css#L452) `.drive-topics-field.editing .drive-topics` | `--mono` |
| [453](../frontend/src/styles.css#L453) `.twist-readout` | `--mono` `--muted-fg` |
| [456](../frontend/src/styles.css#L456) `.settings-section` | `--border` |
| [459](../frontend/src/styles.css#L459) `.tf-tree` | `--mono` |
| [461](../frontend/src/styles.css#L461) `.tf-frame:hover, .tf-frame.highlighted` | `--primary` |
| [462](../frontend/src/styles.css#L462) `.tf-frame.stale` | `--warn` |
| [463](../frontend/src/styles.css#L463) `.tf-frame.flagged` | `--warn` |
| [465](../frontend/src/styles.css#L465) `.tf-age` | `--muted-fg` |

#### Cameras (ui/CameraPanels.tsx)

| line | reads |
|---|---|
| [473](../frontend/src/styles.css#L473) `.camera-tab` | `--mono` `--muted-fg` |
| [475](../frontend/src/styles.css#L475) `.camera-tab:hover, .camera-tab:focus-visible` | `--fg` `--accent` |
| [476](../frontend/src/styles.css#L476) `.camera-tab.on` | `--fg` `--accent` `--border` `--primary` |
| [482](../frontend/src/styles.css#L482) `.camera-body` | `--scene-bg` `--bg` |
| [503](../frontend/src/styles.css#L503) `.camera-fit[aria-pressed="true"]` | `--primary` |
| [504](../frontend/src/styles.css#L504) `.camera-placeholder` | `--muted-fg` |
| [506](../frontend/src/styles.css#L506) `.quality-gear.dr-btn--icon` | `--fg` `--bg` `--border-strong` |
| [508](../frontend/src/styles.css#L508) `.quality-gear.dr-btn--icon:hover, .camera-quality.open .quality-gear` | `--fg` `--lv-over-video`* `--bg` |
| [509](../frontend/src/styles.css#L509) `.quality-menu` | `--shadow-md` |
| [510](../frontend/src/styles.css#L510) `.quality-title` | `--muted-fg` |
| [512](../frontend/src/styles.css#L512) `.quality-option:hover, .quality-option:focus-visible` | `--accent` `--border-strong` |
| [513](../frontend/src/styles.css#L513) `.quality-option.on` | `--primary` |
| [514](../frontend/src/styles.css#L514) `.quality-name` | `--fg` |
| [515](../frontend/src/styles.css#L515) `.quality-about` | `--muted-fg` |

#### 2D map chrome (ui/MapPanel.tsx)

| line | reads |
|---|---|
| [523](../frontend/src/styles.css#L523) `.map-control.dr-btn--icon` | `--shadow-md` `--card` |
| [524](../frontend/src/styles.css#L524) `.map-settings[aria-pressed="true"]` | `--primary` |
| [526](../frontend/src/styles.css#L526) `.map-settings-menu` | `--card` `--shadow-md` |
| [527](../frontend/src/styles.css#L527) `.map-setting` | `--sans` `--muted-fg` |
| [530](../frontend/src/styles.css#L530) `.map-slice-bound` | `--muted-fg` |
| [533](../frontend/src/styles.css#L533) `.map-slice-frame` | `--primary` `--mono` `--muted-fg` |
| [534](../frontend/src/styles.css#L534) `.map-source` | `--mono` `--fg` |
| [536](../frontend/src/styles.css#L536) `.map-body` | `--scene-bg` `--bg` |
| [537](../frontend/src/styles.css#L537) `.map-follow[aria-pressed="true"], .view-follow[aria-pressed="true"]` | `--primary` |
| [539](../frontend/src/styles.css#L539) `font: 11px var(--sans); background: color-mix(in srgb, var(--card) 88%` | `--sans` `--card` `--primary` `--fg` |
| [546](../frontend/src/styles.css#L546) `font: 12px var(--sans); color: var(--muted-fg); }` | `--sans` `--muted-fg` |
| [547](../frontend/src/styles.css#L547) `.map-problem` | `--sans` `--warn` |
| [548](../frontend/src/styles.css#L548) `padding: 3px 7px; background: color-mix(in srgb, var(--card) 80%, tran` | `--card` |

#### Phone drive HUD, thumb sticks, stats overlay (ui/DriveHud.tsx, ui/StatsOverlay.tsx)

| line | reads |
|---|---|
| [553](../frontend/src/styles.css#L553) `.drive-hud.mobile` | `--dim-inset-bottom`* |
| [554](../frontend/src/styles.css#L554) `--hud-center: 104px; display: grid; grid-template-columns: 1fr var(--h` | `--hud-center`* |
| [556](../frontend/src/styles.css#L556) `--stick: clamp(112px, min(33vw, 26vh), 160px); --stick-white: color-mi` | `--fg` |
| [563](../frontend/src/styles.css#L563) `.drive-hud.mobile > .hud-speed` | `--hud-center`* |
| [564](../frontend/src/styles.css#L564) `.drive-hud.mobile > .hud-speed > .speed-stepper` | `--card` `--radius` |
| [571](../frontend/src/styles.css#L571) `.dr-thumbstick-base` | `--stick`* |
| [572](../frontend/src/styles.css#L572) `border: 1px solid var(--border-strong); background: var(--card);` | `--border-strong` `--card` |
| [573](../frontend/src/styles.css#L573) `border: 1px solid var(--stick-white); background: radial-gradient(circ` | `--stick-white`* `--card` |
| [575](../frontend/src/styles.css#L575) `.stick-zone.dr-thumbstick--active .dr-thumbstick-base` | `--fg` `--lv-over-video`* |
| [577](../frontend/src/styles.css#L577) `border: 1.5px solid var(--fg); background: var(--muted-fg);` | `--fg` `--muted-fg` |
| [578](../frontend/src/styles.css#L578) `border: 1.5px solid color-mix(in srgb, var(--fg) 80%, transparent); ba` | `--fg` `--primary` |
| [579](../frontend/src/styles.css#L579) `.stick-zone.dr-thumbstick--active .dr-thumbstick-knob` | `--primary` `--fg` `--lv-over-video`* |
| [582](../frontend/src/styles.css#L582) `.dr-thumbstick-guide::before, .dr-thumbstick-guide::after` | `--fg` |
| [585](../frontend/src/styles.css#L585) `.dr-thumbstick-label` | `--sans` `--fg` |
| [586](../frontend/src/styles.css#L586) `text-transform: uppercase; letter-spacing: 0.12em; text-shadow: 0 1px ` | `--bg` |
| [589](../frontend/src/styles.css#L589) `.hud-note` | `--mono` |
| [590](../frontend/src/styles.css#L590) `.drive-hud.mobile .hud-note` | `--muted-fg` |
| [591](../frontend/src/styles.css#L591) `.app .drive-hud.mobile .stop-button` | `--sans` |
| [592](../frontend/src/styles.css#L592) `color: var(--primary-fg); background: var(--lv-stop); border: 2px soli` | `--primary-fg` `--lv-stop`* `--fg` |
| [593](../frontend/src/styles.css#L593) `.app .drive-hud.mobile .stop-button:active, .app .drive-hud.mobile .st` | `--lv-stop-hover`* `--lv-over-video`* |
| [594](../frontend/src/styles.css#L594) `.app .drive-hud.mobile .boost-button` | `--card` |
| [595](../frontend/src/styles.css#L595) `.drive-hud.mobile .boost-button[aria-pressed="true"]` | `--fg` `--lv-over-video`* |
| [600](../frontend/src/styles.css#L600) `.drive-hud.mobile` | `--phone-hud-h`* |
| [602](../frontend/src/styles.css#L602) `.drive-hud.mobile > .stick-zone` | `--stick`* |
| [605](../frontend/src/styles.css#L605) `.mobile .zone-stage .drive-hint .drive-hint-waiting` | `--phone-hud-h`* `--dim-inset-bottom`* |
| [609](../frontend/src/styles.css#L609) `.drive-hud.mobile .hud-note` | `--fg` `--bg` |
| [624](../frontend/src/styles.css#L624) `.stats-overlay` | `--dim-inset-left`* `--dim-inset-bottom`* |

#### Status panel (ui/InfoPanels.tsx)

| line | reads |
|---|---|
| [629](../frontend/src/styles.css#L629) `.status-robot` | `--sans` |
| [631](../frontend/src/styles.css#L631) `.status-format-label` | `--mono` `--label-case` `--muted-fg` |
| [633](../frontend/src/styles.css#L633) `.status-row` | `--hair` `--border` |
| [634](../frontend/src/styles.css#L634) `.status-row dt` | `--muted-fg` |
| [635](../frontend/src/styles.css#L635) `.status-row dd` | `--mono` |
| [636](../frontend/src/styles.css#L636) `.status-row dd.tone-ok` | `--ok` |
| [637](../frontend/src/styles.css#L637) `.status-row dd.tone-warn` | `--warn` |
| [638](../frontend/src/styles.css#L638) `.status-row dd.tone-bad` | `--lv-stop`* |

#### Network panel (ui/NetworkPanel.tsx)

| line | reads |
|---|---|
| [642](../frontend/src/styles.css#L642) `:root` | `--muted-fg` |
| [645](../frontend/src/styles.css#L645) `.net-panel .dim` | `--muted-fg` |
| [649](../frontend/src/styles.css#L649) `.wifi-bars i` | `--border-strong` |
| [650](../frontend/src/styles.css#L650) `.wifi-bars i.on` | `--ok` |
| [651](../frontend/src/styles.css#L651) `.net-tile` | `--hair` `--border` `--card` |
| [652](../frontend/src/styles.css#L652) `.net-tile-label` | `--muted-fg` |
| [653](../frontend/src/styles.css#L653) `.net-tile-value` | `--sans` `--fg` |
| [654](../frontend/src/styles.css#L654) `.net-tile-unit` | `--muted-fg` |
| [655](../frontend/src/styles.css#L655) `.net-tile-detail` | `--muted-fg` |
| [656](../frontend/src/styles.css#L656) `.net-dot` | `--muted-fg` |
| [657](../frontend/src/styles.css#L657) `.net-dot.tone-ok` | `--ok` |
| [658](../frontend/src/styles.css#L658) `.net-dot.tone-warn` | `--warn` |
| [659](../frontend/src/styles.css#L659) `.net-dot.tone-bad` | `--danger` |
| [667](../frontend/src/styles.css#L667) `.net-grid line` | `--hair` `--border` |
| [668](../frontend/src/styles.css#L668) `.net-grid text` | `--mono` `--muted-fg` |
| [669](../frontend/src/styles.css#L669) `.net-band` | `--raised` `--card` |
| [670](../frontend/src/styles.css#L670) `.net-latency` | `--net-1`* |
| [671](../frontend/src/styles.css#L671) `.net-latency-end` | `--net-1`* `--raised` `--card` |
| [672](../frontend/src/styles.css#L672) `.net-cursor` | `--fg` |
| [673](../frontend/src/styles.css#L673) `.net-readout` | `--border` `--raised` `--card` `--shadow-md` |
| [674](../frontend/src/styles.css#L674) `.net-readout-head` | `--muted-fg` |
| [676](../frontend/src/styles.css#L676) `.net-readout-row > span:last-child` | `--mono` |
| [678](../frontend/src/styles.css#L678) `.net-readout-row.strong > span` | `--mono` |
| [679](../frontend/src/styles.css#L679) `.net-readout .net-name` | `--muted-fg` |
| [681](../frontend/src/styles.css#L681) `.net-readout-close` | `--muted-fg` |
| [690](../frontend/src/styles.css#L690) `.net-streams th` | `--raised` `--card` `--mono` `--muted-fg` `--border` |
| [691](../frontend/src/styles.css#L691) `.net-streams td` | `--hair` `--border` |
| [693](../frontend/src/styles.css#L693) `.net-streams .net-col-rate` | `--mono` |
| [698](../frontend/src/styles.css#L698) `.net-latency-toggle` | `--mono` |
| [699](../frontend/src/styles.css#L699) `.net-latency-toggle:hover, .net-latency-toggle.open` | `--hair` `--border` |
| [701](../frontend/src/styles.css#L701) `.spread-spike` | `--muted-fg` |
| [702](../frontend/src/styles.css#L702) `.net-latency-caret` | `--muted-fg` |
| [706](../frontend/src/styles.css#L706) `.net-latency-stages dt` | `--muted-fg` |
| [707](../frontend/src/styles.css#L707) `.net-latency-stages dd` | `--mono` |
| [708](../frontend/src/styles.css#L708) `.net-streams .net-col-drops` | `--mono` `--muted-fg` |
| [709](../frontend/src/styles.css#L709) `.net-streams .net-col-drops.dropping` | `--warn` |
| [711](../frontend/src/styles.css#L711) `.net-streams tr.paused td` | `--muted-fg` |
| [712](../frontend/src/styles.css#L712) `.net-streams tr.paused .net-stream-name` | `--muted-fg` |
| [713](../frontend/src/styles.css#L713) `.net-streams tr.net-empty td` | `--muted-fg` |
| [717](../frontend/src/styles.css#L717) `.net-stream-tags` | `--mono` `--muted-fg` |
| [720](../frontend/src/styles.css#L720) `:root` | `--net-1`* |
| [725](../frontend/src/styles.css#L725) `.net-priority-value` | `--mono` `--muted-fg` |
| [726](../frontend/src/styles.css#L726) `.net-priority.set .net-priority-value` | `--fg` |
| [729](../frontend/src/styles.css#L729) `.net-step, .net-icon-button` | `--fg` `--sans` |
| [730](../frontend/src/styles.css#L730) `.net-step:hover:not(:disabled), .net-icon-button:hover` | `--accent` `--border` |
| [732](../frontend/src/styles.css#L732) `.net-icon-button.set` | `--primary` |
| [753](../frontend/src/styles.css#L753) `.net-settings` | `--border` `--raised` `--card` `--shadow-md` |
| [754](../frontend/src/styles.css#L754) `.net-settings-head` | `--border` |
| [760](../frontend/src/styles.css#L760) `.net-app-default` | `--mono` `--muted-fg` |
| [761](../frontend/src/styles.css#L761) `.net-field-ends` | `--muted-fg` |
| [762](../frontend/src/styles.css#L762) `.net-field-note` | `--muted-fg` |
| [764](../frontend/src/styles.css#L764) `.net-settings-foot` | `--border` |
| [766](../frontend/src/styles.css#L766) `.net-about` | `--muted-fg` |
| [769](../frontend/src/styles.css#L769) `.net-link` | `--primary` |

#### Point style picker, scene labels, 3D right-click menu (ui/StylePicker.tsx, ui/SceneMenu.tsx)

| line | reads |
|---|---|
| [773](../frontend/src/styles.css#L773) `.style-card` | `--card` `--fg` `--border` `--radius-lg` `--shadow` |
| [774](../frontend/src/styles.css#L774) `.style-card.on` | `--primary` |
| [776](../frontend/src/styles.css#L776) `.style-about` | `--muted-fg` |
| [778](../frontend/src/styles.css#L778) `background: linear-gradient(135deg, var(--violet), var(--primary) 40%,` | `--violet` `--primary` `--info` `--ok` |
| [780](../frontend/src/styles.css#L780) `.swatch-disc` | `--ok` `--info` `--primary` `--violet` |
| [781](../frontend/src/styles.css#L781) `.swatch-square` | `--info` |
| [782](../frontend/src/styles.css#L782) `.swatch-default` | `--muted-fg` |
| [785](../frontend/src/styles.css#L785) `.scene-label.annotation-label` | `--label-color`* `--warn` |
| [788](../frontend/src/styles.css#L788) `.scene-label.location-label` | `--label-color`* `--warn` |
| [789](../frontend/src/styles.css#L789) `.scene-menu` | `--shadow-lg` |
| [790](../frontend/src/styles.css#L790) `.scene-menu-where` | `--muted-fg` `--border` |
| [791](../frontend/src/styles.css#L791) `.scene-menu-item` | `--fg` |
| [792](../frontend/src/styles.css#L792) `.scene-menu-item:hover, .scene-menu-item:focus-visible` | `--primary` |
| [797](../frontend/src/styles.css#L797) `.go-to-named-empty` | `--muted-fg` |
| [798](../frontend/src/styles.css#L798) `.scene-note` | `--dim-inset-bottom`* `--shadow-lg` |

#### Robot type, arm panel (ui/SettingsPanel.tsx, ui/ArmPanel.tsx)

| line | reads |
|---|---|
| [807](../frontend/src/styles.css#L807) `.joint-row.jogging .joint-name` | `--primary` |
| [808](../frontend/src/styles.css#L808) `.joint-name` | `--mono` |
| [810](../frontend/src/styles.css#L810) `.joint-value` | `--mono` `--muted-fg` |
| [812](../frontend/src/styles.css#L812) `.joint-row .hold-button` | `--mono` |
| [815](../frontend/src/styles.css#L815) `.ee-name` | `--mono` `--muted-fg` |
| [816](../frontend/src/styles.css#L816) `.ee-axis .hold-button` | `--mono` |
| [819](../frontend/src/styles.css#L819) `.ok-text` | `--ok` |
| [820](../frontend/src/styles.css#L820) `.warn-text` | `--warn` |
| [821](../frontend/src/styles.css#L821) `.arm-panel code, .drive-panel code` | `--mono` |

#### Phone top corners and chips (ui/PhoneCorners.tsx)

| line | reads |
|---|---|
| [826](../frontend/src/styles.css#L826) `.corner-button.dr-btn--icon` | `--card` `--shadow-md` |
| [827](../frontend/src/styles.css#L827) `.corner-button[aria-pressed="true"]` | `--primary` |
| [833](../frontend/src/styles.css#L833) `.corner-chips .bar-chip` | `--card` |
| [859](../frontend/src/styles.css#L859) `.view-menu .quality-about` | `--mono` |

#### Steam Deck banner, short screens (ui/SteamDeckBanner.tsx)

| line | reads |
|---|---|
| [864](../frontend/src/styles.css#L864) `font: 12px var(--sans); color: var(--fg); box-shadow: var(--shadow-md)` | `--sans` `--fg` `--shadow-md` `--warn` |
| [865](../frontend/src/styles.css#L865) `.steam-banner > svg` | `--warn` |
| [867](../frontend/src/styles.css#L867) `.steam-result` | `--muted-fg` |
| [868](../frontend/src/styles.css#L868) `.steam-result.tone-warn` | `--warn` |

#### dimos-react control overrides (sliders, field labels, fonts)

| line | reads |
|---|---|
| [883](../frontend/src/styles.css#L883) `:root[data-dr-dark] .dr-slider input[type="range"]::-webkit-slider-run` | `--line` |
| [884](../frontend/src/styles.css#L884) `:root[data-dr-dark] .dr-slider input[type="range"]::-moz-range-track` | `--line` |
| [886](../frontend/src/styles.css#L886) `:root[data-dr-dark] .dr-slider input[type="range"]::-webkit-slider-thu` | `--radius-round` `--primary` |
| [887](../frontend/src/styles.css#L887) `:root[data-dr-dark] .dr-slider input[type="range"]::-moz-range-thumb` | `--radius-round` `--primary` |
| [900](../frontend/src/styles.css#L900) `.dr-btn, .dr-select, .dr-input, .dr-check-label` | `--hud` `--sans` |

#### Planner, camera tools row, saved poses, glass-to-glass, action bar (ui/ManipPanel.tsx, ui/CameraPanels.tsx, ui/GlassToGlass.tsx, ui/ActionBar.tsx)

| line | reads |
|---|---|
| [904](../frontend/src/styles.css#L904) `.manip-panel code` | `--mono` |
| [910](../frontend/src/styles.css#L910) `.icon-label` | `--sans` |
| [922](../frontend/src/styles.css#L922) `height: 28px; min-height: 28px; border: 1px solid var(--border); borde` | `--border` `--radius` |
| [923](../frontend/src/styles.css#L923) `background: color-mix(in srgb, var(--card) 72%, transparent);` | `--card` |
| [927](../frontend/src/styles.css#L927) `.camera-video > .panel-tools .camera-tab + .camera-tab` | `--border` |
| [928](../frontend/src/styles.css#L928) `.camera-video > .panel-tools .camera-tab.on` | `--fg` `--accent` `--primary` |
| [939](../frontend/src/styles.css#L939) `.camera-video > .panel-tools > .panel-info` | `--radius` `--fg` |
| [940](../frontend/src/styles.css#L940) `background: color-mix(in srgb, var(--card) 72%, transparent); backdrop` | `--card` |
| [945](../frontend/src/styles.css#L945) `background: color-mix(in srgb, var(--card) 88%, transparent); border: ` | `--card` `--border` `--radius` `--muted-fg` |
| [950](../frontend/src/styles.css#L950) `.pose-editor` | `--border` `--radius` |
| [951](../frontend/src/styles.css#L951) `.pose-name` | `--fg` `--bg` `--border` `--radius` |
| [954](../frontend/src/styles.css#L954) `.pose-swatch.on` | `--fg` |
| [957](../frontend/src/styles.css#L957) `.saved-pose-hint` | `--fg` `--card` `--border` `--radius` |
| [961](../frontend/src/styles.css#L961) `.saved-pose.running` | `--fg` |
| [967](../frontend/src/styles.css#L967) `.g2g` | `--border` |
| [969](../frontend/src/styles.css#L969) `.g2g-intro a` | `--primary` |
| [975](../frontend/src/styles.css#L975) `.g2g-table th` | `--muted-fg` |
| [977](../frontend/src/styles.css#L977) `.bar-chip.quiet, .corner-chips .bar-chip.quiet` | `--muted-fg` `--card` |
| [978](../frontend/src/styles.css#L978) `.bar-chip.quiet .bar-dot` | `--muted-fg` |
| [979](../frontend/src/styles.css#L979) `.bar-chip.bar-link.quiet` | `--border-strong` |
| [980](../frontend/src/styles.css#L980) `.bar-battery.quiet` | `--muted-fg` |
| [993](../frontend/src/styles.css#L993) `.action-bar .dr-btn` | `--card` |
| [997](../frontend/src/styles.css#L997) `.action-button.add` | `--muted-fg` |
| [998](../frontend/src/styles.css#L998) `.action-button-remove.dr-btn--icon` | `--danger` |
| [999](../frontend/src/styles.css#L999) `.action-button-remove.confirm.dr-btn` | `--danger` |
| [1000](../frontend/src/styles.css#L1000) `.action-result` | `--radius-pill` `--border` `--card` `--fg` `--sans` |
| [1001](../frontend/src/styles.css#L1001) `.action-result.ok` | `--ok` |
| [1002](../frontend/src/styles.css#L1002) `.action-result.bad` | `--danger` |
| [1003](../frontend/src/styles.css#L1003) `.action-add-form, .action-output` | `--shadow-lg` |
| [1005](../frontend/src/styles.css#L1005) `.action-add-error` | `--danger` |
| [1006](../frontend/src/styles.css#L1006) `.action-output-head` | `--muted-fg` |
| [1007](../frontend/src/styles.css#L1007) `.action-output pre` | `--mono` |
| [1008](../frontend/src/styles.css#L1008) `.action-output pre.stderr` | `--danger` |
| [1009](../frontend/src/styles.css#L1009) `.action-button.running.dr-btn` | `--primary` |
| [1015](../frontend/src/styles.css#L1015) `.g2g-unreadable` | `--warn` |
| [1017](../frontend/src/styles.css#L1017) `.g2g-window` | `--card` `--border-strong` `--radius-lg` `--shadow-lg` |
| [1018](../frontend/src/styles.css#L1018) `.g2g-window-head` | `--border` |
| [1021](../frontend/src/styles.css#L1021) `.g2g-window-resize` | `--border-strong` |
| [1022](../frontend/src/styles.css#L1022) `.g2g-warning` | `--warn` |

#### Panel close and cog popover (ui/Panel.tsx)

| line | reads |
|---|---|
| [1025](../frontend/src/styles.css#L1025) `.panel-close.dr-btn--icon.icon-button` | `--muted-fg` |
| [1026](../frontend/src/styles.css#L1026) `.panel-close.dr-btn--icon.icon-button:hover:not(:disabled)` | `--danger` `--hover` `--border` |
| [1027](../frontend/src/styles.css#L1027) `.panel-settings-pop` | `--shadow-lg` |

#### Plot panels (ui/PlotPanel.tsx)

| line | reads |
|---|---|
| [1033](../frontend/src/styles.css#L1033) `.plot-legend-item` | `--sans` `--fg` |
| [1037](../frontend/src/styles.css#L1037) `.plot-legend-value` | `--mono` |
| [1038](../frontend/src/styles.css#L1038) `.plot-legend-stats` | `--mono` `--muted-fg` |
| [1042](../frontend/src/styles.css#L1042) `.plot-readout` | `--border-strong` `--radius-sm` `--card` `--shadow-md` `--sans` |
| [1043](../frontend/src/styles.css#L1043) `.plot-readout-time` | `--mono` `--muted-fg` |
| [1045](../frontend/src/styles.css#L1045) `.plot-readout-row b` | `--mono` |
| [1046](../frontend/src/styles.css#L1046) `.plot-empty` | `--muted-fg` `--sans` |
| [1047](../frontend/src/styles.css#L1047) `.plot-picker` | `--shadow-lg` |
| [1048](../frontend/src/styles.css#L1048) `.plot-picker-search` | `--hair` |
| [1051](../frontend/src/styles.css#L1051) `.plot-picker-row` | `--radius-sm` |
| [1052](../frontend/src/styles.css#L1052) `.plot-picker-row:hover, .plot-picker-field:hover` | `--accent` |
| [1053](../frontend/src/styles.css#L1053) `.plot-picker-row.on, .plot-picker-field.on` | `--primary` |
| [1054](../frontend/src/styles.css#L1054) `.plot-picker-name` | `--mono` |
| [1055](../frontend/src/styles.css#L1055) `.plot-picker-type` | `--mono` `--muted-fg` |
| [1057](../frontend/src/styles.css#L1057) `.plot-picker-field` | `--border` `--radius-sm` `--mono` |
| [1061](../frontend/src/styles.css#L1061) `.plot-settings-head` | `--sans` `--muted-fg` |
| [1062](../frontend/src/styles.css#L1062) `.plot-series-settings` | `--border` `--radius-sm` |
| [1065](../frontend/src/styles.css#L1065) `.plot-color` | `--border` `--radius-sm` |
| [1067](../frontend/src/styles.css#L1067) `.plot-inline` | `--sans` `--muted-fg` |

#### The bar along the bottom (ui/TopBar.tsx, ui/DriveHud.tsx DisengagedBanner)

| line | reads |
|---|---|
| [1075](../frontend/src/styles.css#L1075) `.main-bar` | `--lv-bar-h`* `--dim-inset-bottom`* |
| [1076](../frontend/src/styles.css#L1076) `padding: 0 6px; backdrop-filter: var(--blur, none);` | `--blur` |
| [1077](../frontend/src/styles.css#L1077) `background: linear-gradient(color-mix(in srgb, var(--fg) 7%, transpare` | `--fg` `--backdrop` `--lv-bar`* |
| [1084](../frontend/src/styles.css#L1084) `.main-bar .top-settings` | `--border-strong` |
| [1086](../frontend/src/styles.css#L1086) `.main-bar .dr-btn:not(.top-stop):not(.reconnect-button):hover, .main-b` | `--hover` |
| [1088](../frontend/src/styles.css#L1088) `.app .main-bar .dr-btn.top-stop` | `--sans` |
| [1089](../frontend/src/styles.css#L1089) `color: var(--primary-fg); background: var(--lv-stop); border-color: va` | `--primary-fg` `--lv-stop`* |
| [1090](../frontend/src/styles.css#L1090) `.app .main-bar .dr-btn.top-stop:hover` | `--lv-stop-hover`* |
| [1091](../frontend/src/styles.css#L1091) `.top-stop .lv-kbd` | `--primary-fg` `--bg` |
| [1092](../frontend/src/styles.css#L1092) `.main-bar .drive-halt` | `--sans` `--warn` |
| [1095](../frontend/src/styles.css#L1095) `padding: 8px 8px 8px 18px; border-radius: 999px; white-space: nowrap; ` | `--sans` `--primary-fg` `--lv-stop`* |
| [1097](../frontend/src/styles.css#L1097) `.app .main-bar .drive-halt-banner .reconnect-button` | `--sans` `--lv-stop`* |
| [1098](../frontend/src/styles.css#L1098) `background: var(--primary-fg); border-color: var(--primary-fg); }` | `--primary-fg` |
| [1099](../frontend/src/styles.css#L1099) `.app .main-bar .drive-halt-banner .reconnect-button:hover` | `--primary-fg` `--lv-stop`* |
| [1101](../frontend/src/styles.css#L1101) `.app .main-bar .drive-halt-banner .drive-halt-cog` | `--primary-fg` |
| [1102](../frontend/src/styles.css#L1102) `border-color: color-mix(in srgb, var(--primary-fg) 45%, transparent); ` | `--primary-fg` |
| [1103](../frontend/src/styles.css#L1103) `.app .main-bar .drive-halt-banner .drive-halt-cog:hover, .app .main-ba` | `--primary-fg` |
| [1104](../frontend/src/styles.css#L1104) `.drive-halt-threshold` | `--sans` |
| [1106](../frontend/src/styles.css#L1106) `@keyframes reconnect-pulse` | `--lv-stop`* |
| [1109](../frontend/src/styles.css#L1109) `background: var(--primary); color: var(--primary-fg); font: 700 10.5px` | `--primary` `--primary-fg` `--mono` `--card` `--radius-pill` |

#### Held drive keys (ui/KeyOverlay.tsx)

| line | reads |
|---|---|
| [1115](../frontend/src/styles.css#L1115) `.drive-key-grid .key` | `--bg` |
| [1116](../frontend/src/styles.css#L1116) `.drive-key-grid .key.down` | `--primary` |

#### Settings drawer and drop zones (ui/SettingsDrawer.tsx)

| line | reads |
|---|---|
| [1123](../frontend/src/styles.css#L1123) `.settings-drawer` | `--card` `--blur` `--shadow-lg` |
| [1124](../frontend/src/styles.css#L1124) `.settings-drawer.left` | `--border-strong` |
| [1125](../frontend/src/styles.css#L1125) `.settings-drawer.right` | `--border-strong` |
| [1126](../frontend/src/styles.css#L1126) `.drawer-head` | `--display` `--sans` `--label-case` `--track-label` `--muted-fg` |
| [1131](../frontend/src/styles.css#L1131) `border: 1px solid var(--border); background: color-mix(in srgb, var(--` | `--border` `--fg` `--radius-lg` |
| [1132](../frontend/src/styles.css#L1132) `.panel-thumb:hover` | `--primary` `--hover` |
| [1133](../frontend/src/styles.css#L1133) `.panel-thumb-pic` | `--muted-fg` `--input-bg` `--bg` `--radius` |
| [1134](../frontend/src/styles.css#L1134) `.panel-thumb:hover .panel-thumb-pic` | `--primary` |
| [1135](../frontend/src/styles.css#L1135) `.panel-thumb-title` | `--sans` `--fg` |
| [1139](../frontend/src/styles.css#L1139) `border: 2px dashed color-mix(in srgb, var(--primary) 70%, transparent)` | `--primary` `--radius-lg` |
| [1140](../frontend/src/styles.css#L1140) `.drop-zone.on, .drop-zone:hover` | `--primary` |
| [1141](../frontend/src/styles.css#L1141) `.drop-zone-title` | `--sans` `--fg` |
| [1142](../frontend/src/styles.css#L1142) `.drop-zone-about` | `--sans` `--muted-fg` |
| [1143](../frontend/src/styles.css#L1143) `.drop-ghost` | `--primary` `--card` `--shadow-lg` `--sans` |
| [1144](../frontend/src/styles.css#L1144) `.drop-hint` | `--card` `--border-strong` `--sans` |
| [1145](../frontend/src/styles.css#L1145) `.drop-hint .dim` | `--muted-fg` |

#### Empty main view, gamepad modal, drive hint, joint control (App.tsx, ui/GamepadModal.tsx, ui/KeyOverlay.tsx, ui/JointControl.tsx)

| line | reads |
|---|---|
| [1149](../frontend/src/styles.css#L1149) `.ws-empty-card` | `--muted-fg` `--sans` |
| [1150](../frontend/src/styles.css#L1150) `.ws-empty-card b` | `--sans` `--fg` |
| [1151](../frontend/src/styles.css#L1151) `.ws-empty-card:hover b` | `--primary` |
| [1153](../frontend/src/styles.css#L1153) `.ws-empty-arrow path` | `--primary` |
| [1154](../frontend/src/styles.css#L1154) `.ws-empty-arrow marker path` | `--primary` |
| [1165](../frontend/src/styles.css#L1165) `.drive-hint` | `--muted-fg` `--sans` |
| [1170](../frontend/src/styles.css#L1170) `.drive-hint b` | `--fg` |
| [1172](../frontend/src/styles.css#L1172) `.drive-hint .key` | `--input-bg` `--card` |
| [1173](../frontend/src/styles.css#L1173) `.drive-hint .key.arrow` | `--primary` |
| [1174](../frontend/src/styles.css#L1174) `.drive-hint .key.shift.wide` | `--sans` |
| [1175](../frontend/src/styles.css#L1175) `.drive-hint .key.shift .dim` | `--muted-fg` |
| [1200](../frontend/src/styles.css#L1200) `.joint-control-toggle[aria-pressed="true"]` | `--primary` |
| [1201](../frontend/src/styles.css#L1201) `.joint-top` | `--card` `--border-strong` `--shadow-md` |
| [1203](../frontend/src/styles.css#L1203) `background: var(--card); border-left: 1px solid var(--border-strong); ` | `--card` `--border-strong` |

#### Settings groups (ui/SettingsPanel.tsx, ui/SettingsGroup.tsx)

| line | reads |
|---|---|
| [1216](../frontend/src/styles.css#L1216) `.set-group-title` | `--sans` `--fg` |
| [1217](../frontend/src/styles.css#L1217) `.set-advanced-title` | `--border-strong` |
| [1218](../frontend/src/styles.css#L1218) `.set-card` | `--border` `--radius-lg` `--fg` `--card` |
| [1219](../frontend/src/styles.css#L1219) `.set-dim` | `--muted-fg` |
| [1221](../frontend/src/styles.css#L1221) `.app-settings .set-card > * + *` | `--border` |
| [1222](../frontend/src/styles.css#L1222) `.app-settings .set-row.dr-field--inline > .dr-field-label` | `--fg` |
| [1228](../frontend/src/styles.css#L1228) `.set-link` | `--fg` `--sans` |
| [1229](../frontend/src/styles.css#L1229) `.set-link:hover` | `--hover` |
| [1230](../frontend/src/styles.css#L1230) `.set-link:focus-visible` | `--primary` |
| [1231](../frontend/src/styles.css#L1231) `.set-link svg` | `--muted-fg` |
| [1234](../frontend/src/styles.css#L1234) `.app-settings .set-row-note, .app-settings .set-row > .dr-field-hint` | `--muted-fg` `--sans` |
| [1235](../frontend/src/styles.css#L1235) `.set-row-note code` | `--mono` `--muted-fg` |
| [1236](../frontend/src/styles.css#L1236) `.set-chevron` | `--muted-fg` |
| [1240](../frontend/src/styles.css#L1240) `.set-row-line > .dr-field-label` | `--fg` |
| [1241](../frontend/src/styles.css#L1241) `.app-settings .drive-topics` | `--mono` |
| [1242](../frontend/src/styles.css#L1242) `.drive-topics-auto` | `--border` `--bg` `--muted-fg` |
| [1244](../frontend/src/styles.css#L1244) `.app .app-settings .set-fold > summary.dr-disclosure__summary` | `--sans` |

#### Desktop panel headers, steppers, seams, boot shell (ui/Panel.tsx, ui/Stepper.tsx, ui/BootShell.tsx)

| line | reads |
|---|---|
| [1252](../frontend/src/styles.css#L1252) `.panel-tools .dr-btn:not(.dr-btn--primary):hover, .camera-tools .dr-bt` | `--hover` |
| [1257](../frontend/src/styles.css#L1257) `height: 26px; margin: 4px; padding: 0 2px 0 10px; gap: 4px; border: 1p` | `--border-strong` `--radius-lg` |
| [1258](../frontend/src/styles.css#L1258) `.app.desktop .lv-panel.collapsed > .panel-head` | `--border-strong` |
| [1259](../frontend/src/styles.css#L1259) `.app.desktop .lv-panel > .panel-head::before` | `--radius-lg` |
| [1263](../frontend/src/styles.css#L1263) `.speed-stepper > .dr-btn.dr-btn--icon` | `--accent-alt` |
| [1264](../frontend/src/styles.css#L1264) `.speed-stepper > .dr-btn.dr-btn--icon:hover:not(:disabled)` | `--accent-alt` |
| [1265](../frontend/src/styles.css#L1265) `.speed-stepper > .dr-btn.dr-btn--icon:active:not(:disabled)` | `--accent-alt` |
| [1266](../frontend/src/styles.css#L1266) `.speed-stepper > .dr-btn.dr-btn--icon:disabled` | `--muted-fg` `--border` |
| [1269](../frontend/src/styles.css#L1269) `.app.desktop .lv-panel.zone-left` | `--border-strong` |
| [1270](../frontend/src/styles.css#L1270) `.app.desktop .lv-panel.zone-right` | `--border-strong` |
| [1271](../frontend/src/styles.css#L1271) `.app.desktop .lv-panel.zone-left, .app.desktop .lv-panel.zone-right, .` | `--border-strong` |
| [1273](../frontend/src/styles.css#L1273) `.boot-shell` | `--bg` |
| [1274](../frontend/src/styles.css#L1274) `.boot-shell-stage` | `--lv-bar-h`* `--text-dim`* `--text`* |

## (b) Hardcoded, should come from the theme

### styles.css

| where | value | proposed token |
|---|---|---|
| [styles.css:75](../frontend/src/styles.css#L75) `--record` (Record's red) | `var(--close-red, #ef5350)`: the fallback is used by every skin without `--close-red` | `--close-red` in every skin (new: `state` danger red) |
| [styles.css:484](../frontend/src/styles.css#L484) `.camera-takeover` | `rgba(0,0,0,.72)` background, `#fff` text, `8px` radius | `--scrim`, new: `overlay` fg, `--radius-lg` |
| [styles.css:485](../frontend/src/styles.css#L485) `.camera-stalled` | `rgba(0,0,0,.65)`, `#fff`, `6px` | `--scrim`, new: `overlay` fg, `--radius` |
| [styles.css:642](../frontend/src/styles.css#L642) `--net-1..7` (light) | `#2a78d6 #eb6834 #1baf7a #eda100 #e87ba4 #008300 #4a3aa7` | new: `chart` categorical 1-7 |
| [styles.css:643](../frontend/src/styles.css#L643) `--net-1..7` (dark, `[data-dr-dark]`) | `#3987e5 #d95926 #199e70 #c98500 #d55181 #008300 #9085e9` | new: `chart` categorical 1-7 |
| [styles.css:720](../frontend/src/styles.css#L720) `--net-heat-hot` | `#e0402a` | new: `chart` heat hot (or `--danger`) |
| [styles.css:949](../frontend/src/styles.css#L949) `.saved-pose` text shadow | `rgb(0 0 0 / .35)` | new: `overlay` shadow |
| [styles.css:1096](../frontend/src/styles.css#L1096) `.drive-halt-banner` shadow | `0 6px 24px rgb(0 0 0 / .45)` | `--shadow-lg` |
| [styles.css:1106](../frontend/src/styles.css#L1106) `@keyframes reconnect-pulse` | `rgb(0 0 0 / .45)` | `--shadow-lg` |
| [styles.css:1122](../frontend/src/styles.css#L1122) `.drawer-scrim` | `rgba(0,0,0,.55)` | `--scrim` |
| [styles.css:1137](../frontend/src/styles.css#L1137) `.drop-zones` | `rgba(0,0,0,.35)` | `--scrim` |
| [styles.css:1274](../frontend/src/styles.css#L1274) `.boot-shell-stage` | `var(--text-dim, var(--text))`: neither is a Desktop var, so it inherits | `--muted-fg` |
| [styles.css:21](../frontend/src/styles.css#L21) scrollbar thumb | radius `4px` | `--radius-sm` |
| [styles.css:270](../frontend/src/styles.css#L270) `.drive-halt-pill` | radius `999px` | `--radius-pill` |
| [styles.css:385](../frontend/src/styles.css#L385) `.scene-label` (unused: labels are dimos-react's `.dr-scene-label`) | radius `4px` | `--radius-sm` (or delete the rules) |
| [styles.css:406](../frontend/src/styles.css#L406) `.gradient-swatch` | radius `4px` | `--radius-sm` |
| [styles.css:460](../frontend/src/styles.css#L460) `.tf-frame` | radius `4px` | `--radius-sm` |
| [styles.css:651](../frontend/src/styles.css#L651) `.net-tile` | radius `8px` | `--radius-lg` |
| [styles.css:673](../frontend/src/styles.css#L673) `.net-readout` | radius `6px` | `--radius` |
| [styles.css:698](../frontend/src/styles.css#L698) `.net-latency-toggle` | radius `4px` | `--radius-sm` |
| [styles.css:729](../frontend/src/styles.css#L729) `.net-step, .net-icon-button` | radius `6px` | `--radius` |
| [styles.css:753](../frontend/src/styles.css#L753) `.net-settings` | radius `8px` | `--radius-lg` |
| [styles.css:777](../frontend/src/styles.css#L777) `.style-swatch` | radius `4px` | `--radius-sm` |
| [styles.css:791](../frontend/src/styles.css#L791) `.scene-menu-item` | radius `4px` | `--radius-sm` |
| [styles.css:1095](../frontend/src/styles.css#L1095) `.drive-halt-banner` | radius `999px` | `--radius-pill` |
| [styles.css:1097](../frontend/src/styles.css#L1097) its Reconnect | radius `999px` | `--radius-pill` |
| [styles.css:1102](../frontend/src/styles.css#L1102) its cog | radius `999px` | `--radius-pill` |
| [styles.css:1241](../frontend/src/styles.css#L1241) `.drive-topics` | radius `6px` | `--radius` |

### TypeScript, HTML and icons

| where | value | proposed token |
|---|---|---|
| [frontend/index.html:32](../frontend/index.html#L32) `<meta name="theme-color">` before boot | `#06090f` | `--bg` at first paint |
| [core/agent.ts:47](../frontend/src/core/agent.ts#L47) agent annotation default (3D and snapshot) | `#ffd166` | `--warn` (the label CSS falls back to it) |
| [core/agent.ts:317](../frontend/src/core/agent.ts#L317) grid over a camera snapshot | `rgba(255,255,255,.35)` | new: `overlay` line |
| [core/agent.ts:318](../frontend/src/core/agent.ts#L318) its text | `rgba(255,255,255,.9)` | new: `overlay` fg |
| [core/agent.ts:319](../frontend/src/core/agent.ts#L319) its font | `10px sans-serif` | `--sans` |
| [core/agent.ts:367](../frontend/src/core/agent.ts#L367) annotated snapshot labels | `bold 14px sans-serif` | `--sans` |
| [core/agent.ts:381](../frontend/src/core/agent.ts#L381) label backing | `rgba(0,0,0,.6)` | `--scrim` |
| [core/app.ts:346](../frontend/src/core/app.ts#L346) placeholder robot box | `0x8a94a6` | new: `robot` body (or `--muted-fg`) |
| [core/armManipView.ts:19](../frontend/src/core/armManipView.ts#L19) reachable target | `#ff7a00` | new: `robot` target (or `--warn`) |
| [core/armManipView.ts:20](../frontend/src/core/armManipView.ts#L20) unreachable target | `#ff1e1e` | `--danger` / new: `robot` |
| [core/armManipView.ts:21](../frontend/src/core/armManipView.ts#L21) plan preview | `#50b4ff` | `--info` / new: `robot` preview |
| [core/armManipView.ts:22](../frontend/src/core/armManipView.ts#L22) collision | `#d228dc` | `--violet` / new: `robot` collision |
| [core/armManipView.ts:23](../frontend/src/core/armManipView.ts#L23) obstacle (no color of its own) | `#37bed2` | `--cyan` / new: `robot` obstacle |
| [core/armManipView.ts:24](../frontend/src/core/armManipView.ts#L24) obstacle proxy | `#ff2d19` | `--danger` |
| [core/armManipView.ts:25](../frontend/src/core/armManipView.ts#L25) best grasp | `rgb(60,220,60)` | `--ok` |
| [core/armManipView.ts:26](../frontend/src/core/armManipView.ts#L26) worst grasp | `rgb(255,160,60)` | `--warn` |
| [core/armManipView.ts:31](../frontend/src/core/armManipView.ts#L31) planned path | `#ffd166` | `--warn` / new: `robot` path |
| [layers/camera3d.tsx:70](../frontend/src/layers/camera3d.tsx#L70) camera frustum | `0xffd166` | `--warn` / new: `robot` |
| [layers/detection2d.ts:14](../frontend/src/layers/detection2d.ts#L14) box label font | `ui-sans-serif, system-ui` | `--sans` |
| [layers/detection2d.ts:32](../frontend/src/layers/detection2d.ts#L32) box label text | `#0b0f14` | new: text on a colored chip |
| [layers/entities.tsx:9](../frontend/src/layers/entities.tsx#L9) person / object / location | `#ff6464 #64ff64 #6464ff` | new: `chart` categorical |
| [layers/entities.tsx:22](../frontend/src/layers/entities.tsx#L22) other entity | `#c8c8c8` | `--muted-fg` |
| [layers/graph.tsx:55](../frontend/src/layers/graph.tsx#L55) graph nodes | `#f5f7fa` | `--fg` |
| [layers/graph.tsx:142](../frontend/src/layers/graph.tsx#L142) graph edges default | `#ffb84d` | `--warn` |
| [core/labels.ts:22](../frontend/src/core/labels.ts#L22) named locations | `#ffd166` | `--warn` |
| [layers/occupancyGrid.tsx:18](../frontend/src/layers/occupancyGrid.tsx#L18) 3D costmap floor | `[21,33,50]` | the 2D map's palette (`--scene-bg`, `--primary`) |
| [layers/occupancyGrid.tsx:19](../frontend/src/layers/occupancyGrid.tsx#L19) wall body | `[38,78,122]` | same |
| [layers/occupancyGrid.tsx:20](../frontend/src/layers/occupancyGrid.tsx#L20) wall rim | `[130,212,255]` | same (`--primary`) |
| [layers/occupancyGrid.tsx:55](../frontend/src/layers/occupancyGrid.tsx#L55) 3D map unknown | `[110,120,135,40]` | `--muted-fg` |
| [layers/occupancyGrid.tsx:58](../frontend/src/layers/occupancyGrid.tsx#L58) 3D map free / occupied | `[235,240,245,70]`, grays | `--fg` |
| [layers/odometry.tsx:149](../frontend/src/layers/odometry.tsx#L149) odometry trail default | `#7cc8ec` (Portal's primary) | `--primary` |
| [layers/pointcloud.tsx:55](../frontend/src/layers/pointcloud.tsx#L55) a cloud's solid color default | `#7fd4ff` | `--primary` |
| [core/render/rendering.ts:34](../frontend/src/core/render/rendering.ts#L34) mesh wireframe default | `#ffb84d` | `--warn` |
| [core/poseGizmo.ts:7](../frontend/src/core/poseGizmo.ts#L7) gizmo axes | `0xe5484d 0x30a46c 0x3e63dd` | `--axis-x/y/z` |
| [core/poseGizmo.ts:80](../frontend/src/core/poseGizmo.ts#L80) gizmo outline | `0xffffff` | `--fg` |
| [core/render/clearVoxels.ts:7](../frontend/src/core/render/clearVoxels.ts#L7) cleared voxels (picks by dark mode itself) | `#8fa3b5` / `#5f7385` | `--muted-fg` (or `--scene-grid-major`) |
| [core/render/frameHighlight.ts:56](../frontend/src/core/render/frameHighlight.ts#L56) highlighted frame's axes | `0xff4d4d 0x3ddc6a 0x4d8dff` | `--axis-x/y/z` |
| [core/robotDescription.ts:166](../frontend/src/core/robotDescription.ts#L166) URDF collision look | `#ff8a3d` | `--warn` / new: `robot` collision |
| [core/robotDescription.ts:167](../frontend/src/core/robotDescription.ts#L167) URDF part without a color | `#d9dde3` | new: `robot` body |
| [core/robotDescription.ts:261](../frontend/src/core/robotDescription.ts#L261) untextured part | `#9aa0a6` | new: `robot` body |
| [layers/tfFrames.tsx:31](../frontend/src/layers/tfFrames.tsx#L31) TF links | `0x9aa5b1` | `--muted-fg` |
| [layers/tfFrames.tsx:33](../frontend/src/layers/tfFrames.tsx#L33) TF problem links | `0xf59e0b` | `--warn` |
| [layers/tfFrames.tsx:52](../frontend/src/layers/tfFrames.tsx#L52) TF axes | `0xef4444 0x22c55e 0x3b82f6` | `--axis-x/y/z` |
| [core/plot.ts:201](../frontend/src/core/plot.ts#L201) plot series colors | 8 hexes | new: `chart` categorical |
| [ui/ManipPanel.tsx:337](../frontend/src/ui/ManipPanel.tsx#L337) text on a saved pose's color | `#fff` | new: text on a colored chip |
| [ui/MapPanel.tsx:943](../frontend/src/ui/MapPanel.tsx#L943) map scale bar font | `ui-monospace, monospace` | `--mono` |
| [frontend/public/icon.svg](../frontend/public/icon.svg) the page's favicon | 8 fixed colors | new: `icon` primary / secondary (one icon.svg) |
| [icon.svg](../icon.svg) the app's icon | same 8 colors | new: `icon` primary / secondary, light / dark var |
| [frontend/public/robots/*.svg](../frontend/public/robots) robot-type icons (one file per type) | per-type accent, `#c4e9f9`, `#1a1d2e`, `#2b3678`, ... as fallbacks | done: `var(--dimos-desktop--robot--icon-…, today's colors mixed by --dimos-desktop--mode--dark)` |
| [ui/RobotIcon.tsx](../frontend/src/ui/RobotIcon.tsx) draws `<type>.svg` inline | one file per type | done: the inline SVG reads the theme's variables |

## (c) Legitimately fixed

| where | value | why |
|---|---|---|
| [styles.css:30](../frontend/src/styles.css#L30) stick ring, knob, Record dot in a square skin | `50% !important` | a stick's travel is a circle |
| [styles.css:49](../frontend/src/styles.css#L49) `.bar-dot` | `50%` | a dot |
| [styles.css:77](../frontend/src/styles.css#L77) `.record-dot` | `50%` | a dot |
| [styles.css:78](../frontend/src/styles.css#L78) recording `.record-dot` | `2px` | the stop glyph's shape |
| [styles.css:571](../frontend/src/styles.css#L571) `.dr-thumbstick-base` | `50%` | a circle |
| [styles.css:576](../frontend/src/styles.css#L576) `.dr-thumbstick-knob` | `50%` | a circle |
| [styles.css:656](../frontend/src/styles.css#L656) `.net-dot` | `50%` | a dot |
| [styles.css:779](../frontend/src/styles.css#L779) `.swatch-splat` | `50%` | the point style's shape |
| [styles.css:780](../frontend/src/styles.css#L780) `.swatch-disc` | `50%` | the point style's shape |
| [styles.css:953](../frontend/src/styles.css#L953) `.pose-swatch` | `50%` | a dot |
| [styles.css:680](../frontend/src/styles.css#L680) `.net-key` | `1px` | a 2 px legend line |
| [styles.css:715](../frontend/src/styles.css#L715) `.net-swatch` | `2px` | an 8 px legend square |
| [styles.css:721](../frontend/src/styles.css#L721) `.net-heat` | `2px` | a 4 px bar |
| [styles.css:1039](../frontend/src/styles.css#L1039) `.plot-swatch` | `2px` | a 10 px legend square |
| [styles.css:493](../frontend/src/styles.css#L493) `.zoom-debug` | `4px` | the hidden zoom debug log (`?debug=zoom`) |
| [styles.css:494](../frontend/src/styles.css#L494) `.zoom-debug` | `rgba(0,0,0,.8)`, `#9f9`, `ui-monospace, Menlo, monospace` | debug only |
| [styles.css:495](../frontend/src/styles.css#L495) `.zoom-debug-head` | `#ff9` | debug only |
| [styles.css:970](../frontend/src/styles.css#L970) `.g2g-code` | `#fff` | the glass-to-glass code must be black on white to be read |
| [core/glassToGlass.ts:76](../frontend/src/core/glassToGlass.ts#L76) (and 78, 90) the code's cells | `#fff`, `#000`, `white` / `black` | machine-readable |
| [core/glassToGlassWorker.ts:32](../frontend/src/core/glassToGlassWorker.ts#L32) its reader | `white` / `black` | machine-readable |
| [core/layers/helpers.ts:59](../frontend/src/core/layers/helpers.ts#L59) `rgba()` | a message's `ColorRGBA` | the data's own color |
| [core/layers/helpers.ts:69](../frontend/src/core/layers/helpers.ts#L69) `colorFor(name)` (paths, boxes, detections, pose arrays) | hue from a hash of the name | one stable color per name |
| [layers/marker.tsx:32](../frontend/src/layers/marker.tsx#L32) (and 74, 117, 150, 186, 187) markers | the marker's colors (`0xffffff` = per-point) | the data's own color |
| [core/sceneData.ts:80](../frontend/src/core/sceneData.ts#L80) (and 245, 257, 272) sim scene materials | the scene file's colors and textures | a picture |
| [core/simLighting.ts:48](../frontend/src/core/simLighting.ts#L48) the sim's sun | `0xffffff` | scene lighting |
| [core/grass.ts:153](../frontend/src/core/grass.ts#L153) grass tint | from the scene's ground color | a picture |
| [core/map2d.ts:205](../frontend/src/core/map2d.ts#L205) lidar-from-above heat ramp | inferno stops | a colormap (could move to a `gradient` var later) |
| [core/render/depth.ts:15](../frontend/src/core/render/depth.ts#L15) depth colormap | `turbo` (dimos-react's RAMPS) | a colormap |
| [ui/ManipPanel.tsx:280](../frontend/src/ui/ManipPanel.tsx#L280) saved-pose colors | 9 hexes | the user's pick |
| [ui/ManipPanel.tsx:384](../frontend/src/ui/ManipPanel.tsx#L384) a pose's color input default | `#8b8d98` | the user's pick |

## Counts

| class | rows |
|---|---|
| (a) reads a theme var | 500 (483 lines of styles.css, 17 elsewhere) |
| (b) hardcoded, should be themed | 78 (28 in styles.css, 50 elsewhere) |
| (c) legitimately fixed | 30 (18 in styles.css, 12 elsewhere) |
