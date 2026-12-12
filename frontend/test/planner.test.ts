// The arm planner's RPCs from the page: its enums by name, its poses flat, and a plan's JointTrajectory read from the
// bytes dimos writes, then thinned for the pages.
import { assertAlmostEquals, assertEquals } from "jsr:@std/assert@1"
import { enumValue, flatPose, plannerState, readJointTrajectory } from "../src/core/planner.ts"
import { summarize } from "../src/core/manipulation.ts"

Deno.test("get_state: enums by name (CBOR sends their values), the end effector's PoseStamped flat", () => {
    const state = plannerState({
        operation_status: 3,
        execution_status: 5,
        groups: { manipulator: { end_effector_pose: { header: { frame_id: "world" }, pose: { position: { x: 0.4, y: 0, z: 0.3 }, orientation: { x: 1, y: 0, z: 0, w: 0 } } } } },
    }) as Record<string, any>
    assertEquals(state.operation_status, { name: "HAS_PLAN", value: 3 })
    assertEquals(state.execution_status, { name: "COMPLETED", value: 5 })
    assertEquals(state.groups.manipulator.end_effector_pose, { frame_id: "world", position: { x: 0.4, y: 0, z: 0.3 }, orientation: { x: 1, y: 0, z: 0, w: 0 } })
    // a hook's reply already names it
    assertEquals(enumValue("PlanStatus", { name: "SUCCEEDED", value: 1 }), { name: "SUCCEEDED", value: 1 })
    assertEquals(enumValue("PlanStatus", 99).name, null)
    assertEquals(flatPose(null), null)
})

/** dimos's JointTrajectory.encode(): fingerprint, timestamp, duration, names, then the points */
function trajectoryBytes(names: string[], points: [number, number[]][]): Uint8Array {
    const parts: number[] = [0x2b, 0x3c, 0x4d, 0x5e, 0x6f, 0x70, 0x81, 0x92]
    const f64 = (value: number) => {
        const view = new DataView(new ArrayBuffer(8))
        view.setFloat64(0, value)
        parts.push(...new Uint8Array(view.buffer))
    }
    const i32 = (value: number) => {
        const view = new DataView(new ArrayBuffer(4))
        view.setInt32(0, value)
        parts.push(...new Uint8Array(view.buffer))
    }
    f64(1796636946.5)
    f64(points.at(-1)?.[0] ?? 0)
    i32(names.length)
    for (const name of names) {
        const bytes = new TextEncoder().encode(name)
        i32(bytes.length)
        parts.push(...bytes)
    }
    i32(points.length)
    for (const [time, positions] of points) {
        f64(time)
        i32(positions.length)
        positions.forEach(f64)
        positions.forEach(() => f64(0))
    }
    return new Uint8Array(parts)
}

Deno.test("a plan's JointTrajectory from its bytes, thinned for the pages with its last point kept", () => {
    const points = Array.from({ length: 301 }, (_, index) => [index / 100, [index / 500, -index / 500]] as [number, number[]])
    const bytes = trajectoryBytes(["arm/joint1", "arm/joint2"], points)
    const trajectory = readJointTrajectory(bytes)
    assertEquals(trajectory.joint_names, ["arm/joint1", "arm/joint2"])
    assertEquals(trajectory.points.length, 301)
    assertAlmostEquals(trajectory.duration, 3)
    const target = { groups: ["manipulator"], joints: { "arm/joint1": 0.6 }, poses: {}, source: "joints" as const }
    // a planner's plan carries the message as { ref, bytes } (the page's codec has no JointTrajectory)
    const plan = summarize({ plan_id: "84a9de8e", trajectory: { ref: "dimos.msgs.trajectory_msgs.JointTrajectory:JointTrajectory", bytes } }, ["manipulator"], "joint", target)
    assertEquals(plan.id, "84a9de8e")
    assertEquals(plan.jointNames, ["arm/joint1", "arm/joint2"])
    assertEquals(plan.times.length, plan.positions.length)
    assertEquals(plan.positions.length <= 121 && plan.positions.length > 50, true)
    assertEquals(plan.positions.at(-1), [0.6, -0.6])
    // a hook's plan carries it as JSON already
    const hooked = summarize({ plan_id: "c1", trajectory: { duration: 1, joint_names: ["j"], points: [{ time_from_start: 1, positions: [0.2] }] } }, ["manipulator"], "cartesian", target)
    assertEquals(hooked.positions, [[0.2]])
})
