// The arm planner's RPCs (dimos's ManipulationModule), called from the page: dim-app's app.call is a zenoh query on
// dimos/rpc/<address>/<method> through Desktop's zenoh-gateway, in dimos's CBOR both ways, as dimos modules call each
// other (it finds the module's run-scoped address through the Coordinator). The replies are turned into the shapes the
// panel reads: enums by name, a PoseStamped flat, and the plan's JointTrajectory read from its bytes (dimos's msgs.js
// can't decode that one).
// @ts-types="dim-app/dim_app.d.ts"
import { DimApp } from "dim-app/dim_app.js"
// @ts-types="dim-app/rpc.d.ts"
import { DimRpcError, rpcMsg } from "dim-app/rpc.js"
import type { Pose } from "./manipulation.ts"

/** the module's class, which is its instance name */
export const PLANNER_CLASS = "ManipulationModule"

// dimos/manipulation/manipulation_spec.py's enums, in member order (each starts at auto()'s 1): CBOR sends a value
const ENUMS = {
    OperationStatus: ["IDLE", "PLANNING", "HAS_PLAN", "EXECUTING"],
    PlanStatus: ["SUCCEEDED", "FAILED", "INVALID_TARGET", "AMBIGUOUS_GROUP", "NO_MOTION"],
    CommandStatus: ["SUCCEEDED", "REJECTED", "FAILED"],
    ExecutionStatus: ["IDLE", "ACCEPTED", "REJECTED", "EXECUTING", "COMPLETED", "ABORTED", "FAULT", "TIMED_OUT", "NO_PLAN", "NO_EXECUTION", "UNCERTAIN"],
}
export type EnumClass = keyof typeof ENUMS

/** An enum as `{name, value}` (a hook's reply already has the name). */
export function enumValue(kind: EnumClass, value: unknown): { name: string | null; value: number } {
    if (value && typeof value === "object" && "name" in value) {
        return value as { name: string | null; value: number }
    }
    return { name: ENUMS[kind][Number(value) - 1] ?? null, value: Number(value) }
}

let app: DimApp | null = null

// made on the first call, so transport.ts's connection (its heartbeat options) is the page's one connection
const dimApp = () => (app ??= new DimApp({ msgDecodeEndpoint: "../../gateways/dimos/msgs.js" }))

/** `ManipulationModule.<method>(*args, **kwargs)`. A method that raised rejects with its exception. */
export async function plannerCall(method: string, args: unknown[] | Record<string, unknown> = [], kwargs: Record<string, unknown> = {}): Promise<unknown> {
    try {
        return await dimApp().call(`${PLANNER_CLASS}.${method}`, args, { kwargs })
    } catch (error) {
        throw error instanceof DimRpcError && error.code === "exception" ? new Error(`${PLANNER_CLASS}.${method} failed: ${error.message}`) : error
    }
}

const stamp = () => {
    const now = Date.now()
    return { sec: Math.floor(now / 1000), nsec: (now % 1000) * 1e6 }
}

/** a planning group's goal joints, as plan_to_joints takes them */
export const jointStateMsg = (name: string[], position: number[]) => rpcMsg("sensor_msgs.JointState", { header: { stamp: stamp(), frame_id: "" }, name, position })

/** a TCP goal, as plan_to_poses takes it */
export const poseStampedMsg = (pose: Pose) => {
    const [x, y, z] = pose.position
    const [qx, qy, qz, qw] = pose.orientation
    return rpcMsg("geometry_msgs.PoseStamped", { header: { stamp: stamp(), frame_id: pose.frame ?? "world" }, pose: { position: { x, y, z }, orientation: { x: qx, y: qy, z: qz, w: qw } } })
}

type XYZ = { x: number; y: number; z: number }
type Quat = XYZ & { w: number }
type RawPoseStamped = { header?: { frame_id?: string }; pose?: { position: XYZ; orientation: Quat }; frame_id?: string; position?: XYZ; orientation?: Quat }

/** a PoseStamped as the panel reads it: frame_id, position and orientation side by side */
export function flatPose(pose: RawPoseStamped | null | undefined) {
    if (!pose) {
        return null
    }
    const inner = pose.pose ?? (pose as { position: XYZ; orientation: Quat })
    return { frame_id: pose.header?.frame_id ?? pose.frame_id ?? "", position: inner.position, orientation: inner.orientation }
}

/** get_state's ManipulationSnapshot with its enums named and its poses flat. */
export function plannerState(raw: Record<string, unknown>) {
    const groups = Object.fromEntries(Object.entries((raw.groups ?? {}) as Record<string, Record<string, unknown>>).map(([id, group]) => [
        id,
        { ...group, end_effector_pose: flatPose(group.end_effector_pose as RawPoseStamped | null) },
    ]))
    return { ...raw, operation_status: enumValue("OperationStatus", raw.operation_status), execution_status: enumValue("ExecutionStatus", raw.execution_status), groups }
}

export interface Trajectory {
    duration: number
    joint_names: string[]
    points: { time_from_start: number; positions: number[] }[]
}

/** dimos's trajectory_msgs.JointTrajectory from its bytes (after the 8-byte fingerprint, big-endian): timestamp,
 * duration, the joint names, then each point's time, joint count, positions and velocities. */
export function readJointTrajectory(bytes: Uint8Array): Trajectory {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    let at = 8
    const f64 = () => (at += 8, view.getFloat64(at - 8))
    const i32 = () => (at += 4, view.getInt32(at - 4))
    f64()
    const duration = f64()
    const joint_names = Array.from({ length: i32() }, () => {
        const length = i32()
        return new TextDecoder().decode(bytes.subarray(at, (at += length)))
    })
    const points = Array.from({ length: i32() }, () => {
        const time_from_start = f64()
        const joints = i32()
        const positions = Array.from({ length: joints }, f64)
        Array.from({ length: joints }, f64)
        return { time_from_start, positions }
    })
    return { duration, joint_names, points }
}

/** A plan's trajectory: a hook's plan carries it as JSON already, the planner's as the message's bytes. */
export function trajectoryOf(trajectory: unknown): Trajectory | null {
    if (!trajectory || typeof trajectory !== "object") {
        return null
    }
    const bytes = (trajectory as { bytes?: unknown }).bytes
    return bytes instanceof Uint8Array ? readJointTrajectory(bytes) : trajectory as Trajectory
}
