// The theme test's 3D view: dimos-react's Viewer (grid, fog, background from the theme) with fixed sample data drawn
// the way this app's layers draw it: a point cloud (pointcloud.tsx's default look), the odometry trail (odometry.tsx),
// a planned path (path.tsx's colorFor), TF links and axes (tfFrames.tsx), the placeholder robot box (core/app.ts), a
// camera frustum (camera3d.tsx), the arm planner's target / preview / obstacle (core/armManipView.ts) and scene labels.
// No clock, no random: the same picture every time.
import * as THREE from "three"
import { applyLook, FatLines, LabelPool, makePointMaterial, Viewer } from "dimos-react/three"
import { colorFor } from "../core/layers/helpers.ts"

/** a fixed pseudo-random sequence (no Math.random), so the cloud is the same every load */
function sequence(seed: number) {
    let state = seed >>> 0
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0
        return state / 0x100000000
    }
}

function roomCloud(): Float32Array {
    const next = sequence(7)
    const points: number[] = []
    const add = (x: number, y: number, z: number) => points.push(x + (next() - 0.5) * 0.03, y + (next() - 0.5) * 0.03, z + (next() - 0.5) * 0.03)
    // floor, four walls 2.4 m high, a table and a box
    for (let x = -4; x <= 4; x += 0.12) {
        for (let y = -3; y <= 3; y += 0.12) {
            add(x, y, 0)
        }
    }
    for (let z = 0; z <= 2.4; z += 0.1) {
        for (let t = -4; t <= 4; t += 0.1) {
            add(t, 3, z)
            add(-4, t * 0.75, z)
        }
        for (let t = -4; t <= 0; t += 0.1) {
            add(4, t * 0.75, z)
        }
    }
    for (let x = 1; x <= 2.4; x += 0.06) {
        for (let y = 0.6; y <= 1.6; y += 0.06) {
            add(x, y, 0.75)
        }
    }
    for (let z = 0; z <= 0.9; z += 0.06) {
        for (let t = 0; t <= 0.6; t += 0.06) {
            add(-2 + t, -1.5, z)
            add(-2 + t, -0.9, z)
            add(-2, -1.5 + t, z)
            add(-1.4, -1.5 + t, z)
        }
    }
    return new Float32Array(points)
}

function lines(viewer: Viewer, width: number, color: THREE.ColorRepresentation, points: [number, number, number][], opacity = 1) {
    const fat = new FatLines(viewer.resolution, { width, color, opacity })
    for (let index = 1; index < points.length; index++) {
        fat.push(...points[index - 1], ...points[index])
    }
    fat.commit()
    return fat.object
}

/** Fills `host` with the sample scene; returns a cleanup. */
export function sampleScene(host: HTMLElement, onProblem: (problem: string) => void): () => void {
    const viewer = new Viewer(host, { clock: () => 0, antialias: true })
    if (viewer.webglError) {
        onProblem(viewer.webglError)
    }
    viewer.dataClock = () => 0
    const scene = viewer.scene

    // the point cloud: pointcloud.tsx's DEFAULTS.look ("default" = rendering.ts's voxel, soft), coloured by height on the memworld ramp
    const positions = roomCloud()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    const material = makePointMaterial(viewer.pixelsPerMeter)
    applyLook(material, { style: "voxel", cubeShade: "soft", size: 0.04, colorMode: "height", gradient: "memworld", axis: 2, opacity: 1 }, [0, 2.4])
    const cloud = new THREE.Points(geometry, material)
    cloud.frustumCulled = false
    scene.add(cloud)

    // the odometry trail (odometry.tsx default #7cc8ec, 4 px) and a planned path (path.tsx: colorFor(name + "path"))
    const trail: [number, number, number][] = []
    for (let step = 0; step <= 40; step++) {
        const angle = (step / 40) * Math.PI * 1.2
        trail.push([-3 + Math.sin(angle) * 1.5 + step * 0.05, -2 + (1 - Math.cos(angle)) * 1.2, 0.02])
    }
    scene.add(lines(viewer, 4, "#7cc8ec", trail)) // theme-ok: theme test's fixed sample data (stands in for robot data)
    scene.add(lines(viewer, 4, colorFor("/plan" + "path"), [[-0.2, 0.2, 0.03], [0.6, 0.4, 0.03], [1.2, -0.4, 0.03], [2.6, -0.8, 0.03], [3.2, -2.2, 0.03]]))

    // the robot: core/app.ts's placeholder box, and its TF links and axes (tfFrames.tsx)
    const robot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a94a6, transparent: true, opacity: 0.7 })) // theme-ok: theme test's fixed sample data (stands in for robot data)
    robot.position.set(-0.4, 0.1, 0.15)
    scene.add(robot)
    scene.add(lines(viewer, 2.5, 0x9aa5b1, [[0, 0, 0], [-0.4, 0.1, 0.3], [-0.2, 0.1, 0.6]], 0.8))
    scene.add(lines(viewer, 4, 0xf59e0b, [[-0.2, 0.1, 0.6], [0.4, -0.2, 0.9]]))
    for (const [origin, size] of [[[0, 0, 0], 0.6], [[-0.4, 0.1, 0.3], 0.4], [[-0.2, 0.1, 0.6], 0.3]] as [[number, number, number], number][]) {
        scene.add(lines(viewer, 3, 0xef4444, [origin, [origin[0] + size, origin[1], origin[2]]]))
        scene.add(lines(viewer, 3, 0x22c55e, [origin, [origin[0], origin[1] + size, origin[2]]]))
        scene.add(lines(viewer, 3, 0x3b82f6, [origin, [origin[0], origin[1], origin[2] + size]]))
    }
    // a camera's frustum (camera3d.tsx, #ffd166)
    const apex: [number, number, number] = [-0.2, 0.1, 0.6]
    const corners: [number, number, number][] = [[0.8, 0.7, 1.1], [0.8, -0.5, 1.1], [0.8, -0.5, 0.3], [0.8, 0.7, 0.3]]
    scene.add(lines(viewer, 1.5, 0xffd166, [apex, corners[0], corners[1], apex, corners[2], corners[3], apex, corners[3], corners[0], corners[1], corners[2]]))

    // the arm planner's target (feasible / infeasible), its preview and an obstacle (core/armManipView.ts)
    const ghost = (color: string, opacity: number, position: [number, number, number], size: number) => {
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }))
        mesh.position.set(...position)
        scene.add(mesh)
    }
    ghost("#ff7a00", 0.7, [1.6, 1.0, 1.1], 0.12) // theme-ok: theme test's fixed sample data (stands in for robot data)
    ghost("#ff1e1e", 0.75, [2.2, 1.3, 1.2], 0.1) // theme-ok: theme test's fixed sample data (stands in for robot data)
    ghost("#50b4ff", 0.55, [1.3, 0.7, 1.0], 0.1) // theme-ok: theme test's fixed sample data (stands in for robot data)
    const obstacle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: "#37bed2", transparent: true, opacity: 0.55, depthWrite: false })) // theme-ok: theme test's fixed sample data (stands in for robot data)
    obstacle.position.set(1.7, 1.1, 0.95)
    scene.add(obstacle)
    scene.add(lines(viewer, 3, "#ffd166", [[1.3, 0.7, 1.0], [1.45, 0.85, 1.2], [1.6, 1.0, 1.1]])) // theme-ok: theme test's fixed sample data (stands in for robot data)

    // labels: a TF frame's, a flagged one, a named location / annotation (core/labels.ts) and a highlighted frame
    const frames = new LabelPool("dr-scene-label dr-frame-label")
    frames.place("base_link", new THREE.Vector3(-0.4, 0.1, 0.3))
    frames.place("⚠ camera_link", new THREE.Vector3(0.4, -0.2, 0.9), "var(--dimos-desktop--primary--fg--warn)").element.classList.add("tf-flagged")
    const notes = new LabelPool("dr-scene-label dr-note")
    notes.place("kitchen", new THREE.Vector3(1.7, 1.1, 1.4), "#ffd166") // theme-ok: theme test's fixed sample data (stands in for robot data)
    notes.place("charging dock\nleft here 2 min ago", new THREE.Vector3(-3, 2.2, 0.6))
    const highlight = new LabelPool("dr-scene-label dr-highlight")
    highlight.place("odom", new THREE.Vector3(0, 0, 0))
    for (const pool of [frames, notes, highlight]) {
        scene.add(pool.group)
    }

    // a fixed camera
    viewer.camera.position.set(-6.5, -6.2, 5.2)
    viewer.controls.target.set(0.2, 0.2, 0.6)
    viewer.controls.enableDamping = false
    viewer.controls.update()
    viewer.requestRender()
    const onTheme = () => viewer.setTheme()
    addEventListener("dimos-react-theme", onTheme)
    return () => {
        removeEventListener("dimos-react-theme", onTheme)
        viewer.dispose()
    }
}
