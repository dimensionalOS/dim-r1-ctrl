// A fake clock for timer-driven tests: setTimeout/setInterval fire, and Date.now() and performance.now() move, only
// when the test ticks it, so what a test sees never depends on how busy the machine is.
import { FakeTime } from "jsr:@std/testing@1/time"

export type { FakeTime }

/** Runs `body` on a fake clock (made before anything in it starts a timer), restoring the real one after. */
export async function onFakeClock(body: (time: FakeTime) => Promise<void> | void): Promise<void> {
    const time = new FakeTime()
    const performanceNow = Object.getOwnPropertyDescriptor(performance, "now")
    const start = time.now
    Object.defineProperty(performance, "now", { value: () => time.now - start, configurable: true, writable: true })
    try {
        await body(time)
    } finally {
        time.restore()
        if (performanceNow) {
            Object.defineProperty(performance, "now", performanceNow)
        } else {
            delete (performance as { now?: unknown }).now
        }
    }
}
