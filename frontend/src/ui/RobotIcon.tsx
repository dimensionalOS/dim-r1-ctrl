// The robot-type icons the Launcher draws: one SVG per type (public/robots), drawn inline so the theme's variables
// reach its colors (Portal's glow in a dark theme, Research's ink in a light one, by --dimos-desktop--mode--dark).
import { useEffect, useId, useState } from "react"
import type { RobotType } from "../profile/types.ts"

const svgs = new Map<RobotType, Promise<string>>()

/** the type's SVG text, fetched once per page */
function robotSvg(type: RobotType): Promise<string> {
    if (!svgs.has(type)) {
        svgs.set(type, fetch(`./robots/${type}.svg`).then((response) => (response.ok ? response.text() : ""), () => ""))
    }
    return svgs.get(type)!
}

export function RobotIcon({ type, size = 32 }: { type: RobotType; size?: number }) {
    const [svg, setSvg] = useState("")
    // each icon's ids made its own, so its gradients and filters never point into another icon on the page
    const prefix = `ri${useId().replace(/[^A-Za-z0-9]/g, "")}-`
    useEffect(() => {
        let current = true
        robotSvg(type).then((text) => current && setSvg(text))
        return () => {
            current = false
        }
    }, [type])
    const html = svg.replace(/(id="|#)ri-/g, `$1${prefix}`)
    return <span className="robot-icon" style={{ width: size, height: size }} aria-hidden="true" data-robot-type={type} dangerouslySetInnerHTML={{ __html: html }} />
}
