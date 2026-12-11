// sensor_msgs.Image / CompressedImage in 3D: the camera's frustum, with the live picture on its far plane, placed
// at the camera's TF frame. Intrinsics come from the matching CameraInfo topic (or a 70° guess without one).
import * as THREE from "three"
import { registerLayer, type LayerContext } from "../core/layers/registry.ts"
import { placeInFixedFrame, subscribeDecoded } from "../core/layers/helpers.ts"
import { headerFrameId } from "../core/lcm/lcm.ts"
import { FatLines } from "dimos-react/three"
import { useStore, type Store } from "../core/store.ts"
import type { Topic } from "../core/transport.ts"
import { cameraInfoFor, isDepthTopic } from "../core/video.ts"
import { DEFAULT_DEPTH_LOOK, DEPTH_COLORMAPS, DepthMaterial, type DepthLook } from "../core/render/depth.ts"
import { type CameraModel, cameraModel, curvedPicture } from "dimos-react/three"
import { Field, NumberInput, Row, Select, Slider, Toggle } from "dimos-react"

export interface Camera3dSettings {
    /** meters from the camera to the picture */
    distance: number
    opacity: number
    image: boolean
    frustum: boolean
    /** "optical": z forward, x right, y down (ROS *_optical_frame); "body": x forward, y left, z up */
    convention: "auto" | "optical" | "body"
    /** depth topics: heat-map colormap and fixed range (null = auto) */
    depth: DepthLook
    /** the picture on a curved surface, each pixel on its own ray through the lens model, instead of a flat plane */
    undistort?: boolean
}

interface Intrinsics {
    width: number
    height: number
    fx: number
    fy: number
    cx: number
    cy: number
    /** the full lens model, when the CameraInfo gave one */
    model?: CameraModel
}

// optical (x right, y down, z forward) → body (x forward, y left, z up)
const OPTICAL_TO_BODY = new THREE.Matrix4().set(0, 0, 1, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0, 1)

class Camera3dLayer {
    readonly root = new THREE.Group()
    #content = new THREE.Group()
    #plane: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
    #video: THREE.MeshBasicMaterial | null = null
    #depth: DepthMaterial | null = null
    #depthSize: [number, number] = [0, 0]
    #stopDepth: (() => void) | null = null
    #frustum: FatLines
    #texture: THREE.VideoTexture | null = null
    #frame: string | null = null
    #intrinsics: Intrinsics | null = null
    #infoKey = ""
    #stopInfo: (() => void) | null = null
    #stopFrame: (() => void) | null = null
    #stopHeader: () => void
    #source
    #element: HTMLVideoElement | null = null
    #videoCallback = 0
    #lastShape = ""
    #checkedInfoAt = 0

    constructor(readonly context: LayerContext, readonly topic: Topic, readonly settings: Store<Camera3dSettings>) {
        this.#content.matrixAutoUpdate = false
        // a floating camera picture is not a place: right-click labels go through it
        this.#content.userData.noPick = true
        this.root.add(this.#content)
        this.#frustum = new FatLines(context.viewer.resolution, { width: 1.5, color: 0xffd166 }) // theme-ok: no theme variable has this color in every theme, so a variable would change today's look
        this.#source = context.video.acquire(topic, "preview")
        if (isDepthTopic(topic)) {
            // depth: a heat map coloured on the GPU, redrawn as each image arrives
            this.#depth = new DepthMaterial()
            this.#plane = new THREE.Mesh(new THREE.BufferGeometry(), this.#depth.material)
            this.#stopDepth = this.#source.depth.subscribe(() => {
                const image = this.#source.depth.get().image
                if (image && this.#depth) {
                    this.#depthSize = [image.width, image.height]
                    this.#depth.update(image, this.settings.get().depth ?? DEFAULT_DEPTH_LOOK)
                    this.#reshape(false)
                    context.viewer.requestRender()
                }
            })
        } else {
            this.#video = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, toneMapped: false })
            this.#plane = new THREE.Mesh(new THREE.BufferGeometry(), this.#video)
            const element = context.video.element(this.#source)
            this.#element = element
            this.#texture = new THREE.VideoTexture(element)
            this.#texture.colorSpace = THREE.SRGBColorSpace
            this.#video.map = this.#texture
            // the view only redraws on demand, so each decoded video frame asks for one
            const onVideoFrame = () => {
                context.viewer.requestRender()
                this.#videoCallback = element.requestVideoFrameCallback(onVideoFrame)
            }
            this.#videoCallback = element.requestVideoFrameCallback(onVideoFrame)
        }
        // pictures don't write depth and draw in a fixed order (depth over colour), so two in one place pick a winner instead of flickering
        this.#plane.renderOrder = this.#depth ? 2 : 1
        this.#plane.material.depthWrite = false
        this.#content.add(this.#plane, this.#frustum.object)
        settings.subscribe(() => this.#reshape(true))
        this.#stopHeader = this.#source.frame.subscribe(() => this.#onHeaderFrame())
        this.#onHeaderFrame()
        this.#findInfo()
    }

    /** The frame_id off each image's message header (zenoh-gateway 0.5.32+, video 0.5.31+); without one, one raw image's. */
    #onHeaderFrame() {
        const { frameId } = this.#source.frame.get()
        if (typeof frameId === "string") {
            this.#stopFrame?.()
            this.#stopFrame = null
            if (frameId !== this.#frame) {
                this.#frame = frameId
                this.#reshape(false)
            }
        } else if (frameId === null) {
            this.#readFrame()
        }
    }

    /** One raw image for its header's frame_id, then unsubscribe (a gateway that sends no message header). */
    #readFrame() {
        if (this.#frame !== null || this.#stopFrame) {
            return
        }
        this.#stopFrame = this.context.connection.subscribe(this.topic.key, { delivery: "latest", maxHz: 1 }, (message) => {
            const frame = headerFrameId(this.topic.type, message.bytes)
            if (frame === null) {
                return
            }
            this.#frame = frame
            this.#stopFrame?.()
            this.#stopFrame = null
            this.#reshape(false)
        })
    }

    /**
     * The image's own frame comes from its message header (see #onHeaderFrame); intrinsics from the CameraInfo whose frame_id is that frame.
     * Several cameras can share one CameraInfo topic (Spot publishes all five on one port), so every info topic is
     * read and only messages for this camera's frame are used; the name-matched topic is the fallback when either
     * side has no frame_id.
     */
    #findInfo() {
        this.#checkedInfoAt = performance.now()
        const infos = this.context.topics().filter((topic) => topic.type === "sensor_msgs.CameraInfo")
        const key = infos.map((topic) => topic.key).join(",")
        if (key === this.#infoKey || this.#intrinsics) {
            return
        }
        this.#stopInfo?.()
        this.#infoKey = key
        const named = cameraInfoFor(this.topic, infos, this.context.profile.cameras.cameraInfo)
        const stops = infos.map((info) =>
            subscribeDecoded(this.context, info, { maxHz: 30, reliable: true }, (message) => {
                const K = message.K ?? []
                const infoFrame = message.header?.frame_id ?? ""
                // an image without a frame_id (the go2 sim's) is matched by name and placed at its info's frame
                const mine = infoFrame && this.#frame ? infoFrame === this.#frame : info.key === named?.key
                if (!mine || !message.width || !K[0]) {
                    return
                }
                if (!this.#frame) {
                    this.#frame = infoFrame
                }
                this.#intrinsics = { width: message.width, height: message.height, fx: K[0], fy: K[4], cx: K[2], cy: K[5], model: cameraModel(message) ?? undefined }
                // intrinsics don't change: stop listening (a shared port is busy)
                this.#stopInfo?.()
                this.#stopInfo = null
                this.#reshape(false)
            })
        )
        this.#stopInfo = () => stops.forEach((stop) => stop())
    }

    #reshape(force: boolean) {
        const settings = this.settings.get()
        const video = this.#source.video.get()
        const [width, height] = this.#depth ? this.#depthSize : [video.width, video.height]
        const intrinsics = this.#intrinsics ?? (width ? guess(width, height) : null)
        if (!intrinsics) {
            return
        }
        const shape = `${JSON.stringify(intrinsics)}/${settings.distance}/${settings.convention}/${this.#frame}/${!!settings.undistort}`
        if (shape === this.#lastShape && !force) {
            return
        }
        this.#lastShape = shape
        const d = settings.distance
        const corner = (u: number, v: number) => new THREE.Vector3(((u - intrinsics.cx) / intrinsics.fx) * d, ((v - intrinsics.cy) / intrinsics.fy) * d, d)
        const [topLeft, topRight, bottomRight, bottomLeft] = [corner(0, 0), corner(intrinsics.width, 0), corner(intrinsics.width, intrinsics.height), corner(0, intrinsics.height)]
        const model = intrinsics.model
        const curved = !!settings.undistort && !!model && !this.#depth
        const geometry = curved ? curvedPicture(model, d) : new THREE.BufferGeometry()
        if (!curved) {
            geometry.setAttribute("position", new THREE.Float32BufferAttribute([...topLeft.toArray(), ...topRight.toArray(), ...bottomRight.toArray(), ...bottomLeft.toArray()], 3))
            geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
            geometry.setIndex([0, 1, 2, 0, 2, 3])
        }
        this.#plane.geometry.dispose()
        this.#plane.geometry = geometry
        if (this.#video) {
            this.#video.opacity = settings.opacity
        } else if (this.#depth) {
            this.#depth.material.uniforms.opacity.value = settings.opacity
        }
        this.#plane.visible = settings.image
        this.#frustum.clear()
        for (const corner of [topLeft, topRight, bottomRight, bottomLeft]) {
            this.#frustum.push(0, 0, 0, corner.x, corner.y, corner.z)
        }
        for (const [a, b] of [[topLeft, topRight], [topRight, bottomRight], [bottomRight, bottomLeft], [bottomLeft, topLeft]]) {
            this.#frustum.push(a.x, a.y, a.z, b.x, b.y, b.z)
        }
        this.#frustum.commit()
        this.#frustum.object.visible = settings.frustum
        // an image's frame_id is optical by ROS convention, so auto means optical unless the frame says it's a body frame
        const optical = settings.convention === "optical" || (settings.convention === "auto" && !/(^|_)body(_|$)/i.test(this.#frame ?? ""))
        this.#content.matrix.copy(optical ? new THREE.Matrix4() : OPTICAL_TO_BODY)
        this.#content.matrixWorldNeedsUpdate = true
        this.context.setStatus({ info: `${intrinsics.width}×${intrinsics.height}${this.#intrinsics ? "" : " (no CameraInfo: 70° guess)"} · ${optical ? "optical" : "body"} frame ${this.#frame || "?"}` })
        this.context.viewer.requestRender()
    }

    update(frame: { now: number; fixedFrame: string }) {
        if (!this.#intrinsics && frame.now - this.#checkedInfoAt > 2000) {
            this.#findInfo()
        }
        if (this.#frame === "" && !this.#intrinsics) {
            // an image with no frame_id is placed by its CameraInfo's frame, so it waits for one rather than sit at the origin
            if (this.root.visible) {
                this.root.visible = false
                this.context.viewer.requestRender()
            }
            this.context.setStatus({ problem: "waiting for a CameraInfo (the image has no frame_id)" })
        } else if (this.#frame !== null) {
            if (placeInFixedFrame(this.context, this.root, this.#frame, frame.fixedFrame)) {
                this.#reshape(false)
            }
        }
    }

    dispose() {
        this.#element?.cancelVideoFrameCallback(this.#videoCallback)
        this.#stopDepth?.()
        this.#depth?.dispose()
        this.#stopInfo?.()
        this.#stopFrame?.()
        this.#stopHeader()
        this.context.video.release(this.topic, "preview")
        this.#texture?.dispose()
        this.#plane.geometry.dispose()
        this.#video?.dispose()
        this.#frustum.dispose()
    }
}

function guess(width: number, height: number): Intrinsics {
    const fx = width / 2 / Math.tan(THREE.MathUtils.degToRad(70) / 2)
    return { width, height, fx, fy: fx, cx: width / 2, cy: height / 2 }
}

function Camera3dSettingsEditor({ settings, topic }: { settings: Store<Camera3dSettings>; topic: Topic }) {
    const value = useStore(settings)
    return (
        <>
            <Field inline label="Picture"><Toggle value={value.image} onChange={(image: boolean) => settings.update({ image })} /></Field>
            {topic && !isDepthTopic(topic) && (
                <Field inline label="Undistort" title="the picture on a curved surface, each pixel on its own ray through the lens (needs a CameraInfo with its distortion)"><Toggle value={!!value.undistort} onChange={(undistort: boolean) => settings.update({ undistort })} /></Field>
            )}
            <Field inline label="Frustum"><Toggle value={value.frustum} onChange={(frustum: boolean) => settings.update({ frustum })} /></Field>
            <Field inline label="Distance"><Slider min={0.2} max={10} step={0.1} value={value.distance} format={(distance: number) => `${distance.toFixed(1)} m`} onChange={(distance: number) => settings.update({ distance })} /></Field>
            <Field inline label="Opacity"><Slider min={0.1} max={1} step={0.05} value={value.opacity} format={(opacity: number) => `${Math.round(opacity * 100)}%`} onChange={(opacity: number) => settings.update({ opacity })} /></Field>
            {topic && isDepthTopic(topic) && (
                <>
                    <Field inline label="Colormap">
                        <Select value={(value.depth ?? DEFAULT_DEPTH_LOOK).colormap} options={DEPTH_COLORMAPS.map((name) => [name, name])} onChange={(colormap: string) => settings.update({ depth: { ...(value.depth ?? DEFAULT_DEPTH_LOOK), colormap } })} />
                    </Field>
                    <Field inline label="Range" title="meters; empty = automatic (2nd–98th percentile)">
                        <Row gap={6}>
                            <NumberInput nullable step={0.1} size="sm" value={(value.depth ?? DEFAULT_DEPTH_LOOK).near} placeholder="auto" onChange={(near: number | null) => settings.update({ depth: { ...(value.depth ?? DEFAULT_DEPTH_LOOK), near } })} />
                            <NumberInput nullable step={0.1} size="sm" value={(value.depth ?? DEFAULT_DEPTH_LOOK).far} placeholder="auto" onChange={(far: number | null) => settings.update({ depth: { ...(value.depth ?? DEFAULT_DEPTH_LOOK), far } })} />
                        </Row>
                    </Field>
                </>
            )}
            <Field inline label="Frame">
                <Select value={value.convention} options={[["auto", "auto (optical unless named body)"], ["optical", "optical (z forward)"], ["body", "body (x forward)"]]} onChange={(convention: string) => settings.update({ convention: convention as Camera3dSettings["convention"] })} />
            </Field>
        </>
    )
}

registerLayer<Camera3dSettings>({
    id: "camera3d",
    label: "Camera in 3D",
    types: ["sensor_msgs.Image", "sensor_msgs.CompressedImage"],
    defaults: { distance: 1.5, opacity: 0.95, image: true, frustum: true, convention: "auto", depth: DEFAULT_DEPTH_LOOK, undistort: false },
    // the camera panels show images; projecting one into the scene is opt-in
    enabledByDefault: () => false,
    create: (context: LayerContext, topic, settings) => new Camera3dLayer(context, topic, settings),
    Settings: Camera3dSettingsEditor,
})
