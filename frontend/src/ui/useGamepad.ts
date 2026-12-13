// The gamepad in the page (core/gamepad.ts has the mapping and the safety rules): polled while one is connected, zeroed
// when the window loses focus (to another window or app; Desktop's shell around the page counts as the page) or the tab
// is hidden. `gamepadStatus` is what the bar's gamepad chip shows. The pad's raw state also goes out as Joy (core/joy.ts)
// while the page has the focus, its rest once when it loses it.
import { useEffect } from "react"
import type { ViewerApp } from "../core/app.ts"
import { GamepadDriver, type GamepadStatus, gamepadSettings, noPad, type PadLike } from "../core/gamepad.ts"
import { Store } from "../core/store.ts"
import { padJoy } from "../core/joy.ts"
import { normalizeMapping, remapPad } from "../core/padMapping.ts"
import { releaseAllThumbSticks } from "dimos-react"

export const gamepadStatus = new Store<GamepadStatus>(noPad())

/** The page has the user's focus: this document, or Desktop's shell around it (it marks the page data-dimos-shell-focused). */
function pageHasFocus(): boolean {
    return document.hasFocus() || document.documentElement.hasAttribute("data-dimos-shell-focused")
}

/** how often a connected pad is read (ms; the drive publishes at its own rate) */
const POLL_MS = 30

export function useGamepad(app: ViewerApp | null) {
    useEffect(() => {
        if (!app || typeof navigator === "undefined" || !navigator.getGamepads) {
            return
        }
        const driver = new GamepadDriver({
            profile: () => app.profile,
            settings: () => gamepadSettings.get(),
            setAxes: (axes) => app.drive.setAxes("gamepad", axes),
            setBoost: (boost) => app.drive.setBoost(boost),
            stop: () => {
                releaseAllThumbSticks()
                app.profile.type === "arm" ? app.arm.stop() : app.drive.stop()
            },
            halted: () => !!app.drive.state.get().halt,
            reconnect: () => void app.reconnect(),
            confirm: () => {
                const focused = document.activeElement
                if (focused instanceof HTMLButtonElement && !focused.disabled) {
                    focused.click()
                }
            },
        }, gamepadStatus)
        const pads = () => [...navigator.getGamepads()] as (PadLike | null)[]
        let timer: ReturnType<typeof setInterval> | null = null
        const poll = () => {
            // not this window's (another app, a hidden tab): zero, and the sticks must come back to rest after
            if (document.hidden || !pageHasFocus()) {
                driver.release()
                app.joy.release("gamepad")
            } else {
                // the driver reads the pad through the gamepad chip's remapping; Joy stays the raw pad
                const mapping = normalizeMapping(gamepadSettings.get().mapping)
                driver.poll(pads().map((pad) => pad && remapPad(pad, mapping)))
                // the same pad the driver reads: the first connected one
                const pad = pads().find((other) => other?.connected)
                pad ? app.joy.sample("gamepad", padJoy(pad)) : app.joy.release("gamepad")
            }
            if (!pads().some((pad) => pad?.connected) && timer !== null) {
                clearInterval(timer)
                timer = null
            }
        }
        const start = () => {
            if (timer === null) {
                timer = setInterval(poll, POLL_MS)
            }
            poll()
        }
        const release = () => {
            driver.release()
            app.joy.release("gamepad")
        }
        const hidden = () => document.hidden && release()
        addEventListener("gamepadconnected", start)
        addEventListener("gamepaddisconnected", poll)
        addEventListener("blur", release)
        document.addEventListener("visibilitychange", hidden)
        // inside Desktop's shell the connect event may go to the shell's frame instead: look once a second as well
        const look = setInterval(() => timer === null && pads().some((pad) => pad?.connected) && start(), 1000)
        if (pads().some((pad) => pad?.connected)) {
            start()
        }
        return () => {
            removeEventListener("gamepadconnected", start)
            removeEventListener("gamepaddisconnected", poll)
            removeEventListener("blur", release)
            document.removeEventListener("visibilitychange", hidden)
            if (timer !== null) {
                clearInterval(timer)
            }
            clearInterval(look)
            release()
        }
    }, [app])
}
