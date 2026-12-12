// Awaiting the event a test needs instead of sleeping for it.
import { setImmediate } from "node:timers"
import { cacheSettled } from "../src/core/meshCache.ts"
import type { Store } from "../src/core/store.ts"

/** Every cache transaction started so far has ended, then the task fake-indexeddb queued as each ended (looking for the
 * next transaction: there is none) has run; it queues those with setImmediate, so this one runs after them. */
export async function indexedDbIdle(): Promise<void> {
    await cacheSettled()
    await new Promise((resolve) => setImmediate(resolve))
}

/** Resolves once `done` holds for the store's value, checked now and on every change. */
export function until<T extends object>(store: Store<T>, done: (value: T) => boolean): Promise<void> {
    return new Promise((resolve) => {
        const check = () => {
            if (done(store.get())) {
                stop()
                resolve()
            }
        }
        const stop = store.subscribe(check)
        check()
    })
}
