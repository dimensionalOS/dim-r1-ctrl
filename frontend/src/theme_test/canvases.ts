// The theme test's 2D drawings with fixed data: the map (ui/MapPanel.tsx's themePalette and its draw order), a plot
// (ui/PlotPanel.tsx's own drawPlot over fixed samples), a camera picture and a depth picture (stand-ins for video).
import { gridPixels, heatLut } from "../core/map2d.ts"
import { DEFAULT_PLOT, type PlotConfig, SERIES_COLORS } from "../core/plot.ts"
import { themePalette } from "../ui/MapPanel.tsx"
import { bufferFor, drawPlot, readTheme } from "../ui/PlotPanel.tsx"

const css = ([r, g, b, a]: number[], alpha = 1) => `rgba(${r}, ${g}, ${b}, ${(a / 255) * alpha})`

function sized(canvas: HTMLCanvasElement): { context: CanvasRenderingContext2D; width: number; height: number } {
    const width = canvas.clientWidth, height = canvas.clientHeight
    canvas.width = width
    canvas.height = height
    return { context: canvas.getContext("2d")!, width, height }
}

/** a fixed occupancy grid: a room with walls, a doorway, furniture, costs around them and unknown outside */
function sampleGrid(width: number, height: number): Int8Array {
    const data = new Int8Array(width * height).fill(-1)
    const set = (x: number, y: number, value: number) => {
        if (x >= 0 && y >= 0 && x < width && y < height) {
            data[y * width + x] = value
        }
    }
    for (let y = 10; y < height - 10; y++) {
        for (let x = 10; x < width - 10; x++) {
            const wall = x === 10 || y === 10 || x === width - 11 || y === height - 11 || (x === 70 && (y < 40 || y > 52))
            const furniture = x > 100 && x < 118 && y > 30 && y < 44
            set(x, y, wall || furniture ? 100 : 0)
        }
    }
    // inflation costs near the walls and furniture
    const copy = data.slice()
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (copy[y * width + x] !== 0) {
                continue
            }
            let near = 99
            for (let dy = -4; dy <= 4; dy++) {
                for (let dx = -4; dx <= 4; dx++) {
                    const other = copy[(y + dy) * width + (x + dx)]
                    if (other === 100) {
                        near = Math.min(near, Math.hypot(dx, dy))
                    }
                }
            }
            if (near < 5) {
                set(x, y, Math.round(90 - near * 18))
            }
        }
    }
    return data
}

export function drawMap(canvas: HTMLCanvasElement) {
    const { context, width, height } = sized(canvas)
    const palette = themePalette()
    context.fillStyle = css(palette.background)
    context.fillRect(0, 0, width, height)
    // the meter grid (every 40 px here)
    context.strokeStyle = css(palette.fg, 0.06)
    context.lineWidth = 1
    context.beginPath()
    for (let x = 0.5; x < width; x += 40) {
        context.moveTo(x, 0)
        context.lineTo(x, height)
    }
    for (let y = 0.5; y < height; y += 40) {
        context.moveTo(0, y)
        context.lineTo(width, y)
    }
    context.stroke()
    // the base map, then a costmap overlay, scaled to fit
    const gridWidth = 160, gridHeight = 100
    const grid = sampleGrid(gridWidth, gridHeight)
    const image = document.createElement("canvas")
    image.width = gridWidth
    image.height = gridHeight
    image.getContext("2d")!.putImageData(new ImageData(gridPixels(grid, gridWidth, gridHeight, palette.gridLut) as Uint8ClampedArray<ArrayBuffer>, gridWidth, gridHeight), 0, 0)
    const scale = Math.min((width - 24) / gridWidth, (height - 40) / gridHeight)
    const left = (width - gridWidth * scale) / 2, top = (height - gridHeight * scale) / 2
    context.imageSmoothingEnabled = false
    context.drawImage(image, left, top, gridWidth * scale, gridHeight * scale)
    // a lidar heat patch (heatLut) in one corner of the room
    const heat = heatLut()
    const patch = new ImageData(30, 20)
    for (let y = 0; y < 20; y++) {
        for (let x = 0; x < 30; x++) {
            const at = Math.round(((x + y) / 48) * 255) * 4
            patch.data.set([heat[at], heat[at + 1], heat[at + 2], 255], (y * 30 + x) * 4)
        }
    }
    const heatImage = document.createElement("canvas")
    heatImage.width = 30
    heatImage.height = 20
    heatImage.getContext("2d")!.putImageData(patch, 0, 0)
    context.globalAlpha = 0.85
    context.drawImage(heatImage, left + 20 * scale, top + 60 * scale, 30 * scale, 20 * scale)
    context.globalAlpha = 1
    // the trail and the robot
    const toScreen = (x: number, y: number): [number, number] => [left + x * scale, top + y * scale]
    context.strokeStyle = css(palette.primary, 0.85)
    context.lineWidth = 2
    context.lineJoin = "round"
    context.lineCap = "round"
    context.beginPath()
    for (let step = 0; step <= 30; step++) {
        const [sx, sy] = toScreen(25 + step * 2.2, 75 - Math.sin(step / 6) * 20)
        step ? context.lineTo(sx, sy) : context.moveTo(sx, sy)
    }
    context.stroke()
    const [rx, ry] = toScreen(25 + 30 * 2.2, 75 - Math.sin(5) * 20)
    context.save()
    context.translate(rx, ry)
    context.rotate(-0.5)
    context.beginPath()
    context.moveTo(11, 0)
    context.lineTo(-7, 7)
    context.lineTo(-3, 0)
    context.lineTo(-7, -7)
    context.closePath()
    context.fillStyle = css(palette.robot)
    context.strokeStyle = css(palette.background)
    context.lineWidth = 2
    context.stroke()
    context.fill()
    context.restore()
    // the scale bar
    context.strokeStyle = css(palette.fg, 0.9)
    context.lineWidth = 2
    context.beginPath()
    context.moveTo(12, height - 16)
    context.lineTo(12, height - 11)
    context.lineTo(92, height - 11)
    context.lineTo(92, height - 16)
    context.stroke()
    context.fillStyle = css(palette.fg, 0.9)
    context.font = "10px ui-monospace, monospace"
    context.textBaseline = "bottom"
    context.fillText("2 m", 14, height - 15)
}

/** the sample plot's fixed clock (ms) and its series, filled once */
const PLOT_NOW = 1_700_000_000_000
export const SAMPLE_PLOT: PlotConfig = {
    ...DEFAULT_PLOT,
    id: 9001,
    historyS: 20,
    marks: [0.8],
    series: [
        { id: "vx", key: "dimos/cmd_vel/geometry_msgs.Twist", field: "linear.x", color: SERIES_COLORS[0], label: "cmd_vel linear.x" },
        { id: "wz", key: "dimos/cmd_vel/geometry_msgs.Twist", field: "angular.z", color: SERIES_COLORS[1], label: "cmd_vel angular.z" },
        { id: "bat", key: "dimos/battery/sensor_msgs.BatteryState", field: "percentage", color: SERIES_COLORS[2], label: "battery", scale: 0.01 },
        { id: "odom", key: "dimos/odom/nav_msgs.Odometry", field: "twist.twist.linear.x", color: SERIES_COLORS[3], label: "odom vx" },
    ],
}

let filled = false
function fillPlot() {
    if (filled) {
        return
    }
    filled = true
    for (const [index, series] of SAMPLE_PLOT.series.entries()) {
        const buffer = bufferFor(SAMPLE_PLOT.id, series.id)
        for (let step = 0; step <= 400; step++) {
            const time = PLOT_NOW - 20_000 + step * 50
            const t = step / 40
            const value = index === 0 ? 0.6 * Math.sin(t) + 0.2 : index === 1 ? 0.9 * Math.cos(t * 1.3) : index === 2 ? 72 - step * 0.01 : 0.5 * Math.sin(t + 1) + 0.1 * Math.sin(t * 5)
            buffer.push(time, value)
        }
    }
}

export function drawSamplePlot(canvas: HTMLCanvasElement) {
    fillPlot()
    const { context, width, height } = sized(canvas)
    drawPlot(context, width, height, SAMPLE_PLOT, PLOT_NOW, readTheme(canvas), { x: width * 0.62, y: height * 0.4 }, (series) => series.label ?? series.field)
}


/** A camera frame stand-in: a fixed painted scene (a picture's colors are data, not theme) with a detection box. */
export function drawCamera(canvas: HTMLCanvasElement) {
    const { context, width, height } = sized(canvas)
    const sky = context.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, "#8fb3d9") // theme-ok: theme test's fixed sample data (stands in for robot data)
    sky.addColorStop(0.55, "#d8e2ea") // theme-ok: theme test's fixed sample data (stands in for robot data)
    sky.addColorStop(0.56, "#7d6b58") // theme-ok: theme test's fixed sample data (stands in for robot data)
    sky.addColorStop(1, "#4a3f35") // theme-ok: theme test's fixed sample data (stands in for robot data)
    context.fillStyle = sky
    context.fillRect(0, 0, width, height)
    context.fillStyle = "#c2b8a3" // theme-ok: theme test's fixed sample data (stands in for robot data)
    context.fillRect(width * 0.12, height * 0.3, width * 0.22, height * 0.32)
    context.fillStyle = "#3d5a73" // theme-ok: theme test's fixed sample data (stands in for robot data)
    context.fillRect(width * 0.58, height * 0.38, width * 0.16, height * 0.26)
    context.fillStyle = "#e9c46a" // theme-ok: theme test's fixed sample data (stands in for robot data)
    context.beginPath()
    context.arc(width * 0.82, height * 0.18, height * 0.07, 0, Math.PI * 2)
    context.fill()
    return { width, height }
}

/** A depth frame stand-in: the depth ramp (heat) over a fixed field. */
export function drawDepth(canvas: HTMLCanvasElement) {
    const { context, width, height } = sized(canvas)
    const heat = heatLut()
    const image = context.createImageData(width, height)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const near = Math.min(1, Math.max(0, 0.25 + 0.6 * (y / height) + 0.2 * Math.sin(x / 40)))
            const at = Math.round(near * 255) * 4
            image.data.set([heat[at], heat[at + 1], heat[at + 2], 255], (y * width + x) * 4)
        }
    }
    context.putImageData(image, 0, 0)
}
