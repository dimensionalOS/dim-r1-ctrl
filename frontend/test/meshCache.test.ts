// The IndexedDB file cache (core/meshCache.ts) and UrdfSource's use of it: a file that came once is drawn from the cache
// on the next load without asking the robot again, and a tab holding the cache's old version open doesn't stall a load.
import { assertEquals } from "jsr:@std/assert@1"
import { DOMParser } from "npm:@xmldom/xmldom@0.8.10"
import { IDBFactory } from "npm:fake-indexeddb@6.0.0"
import { Store } from "../src/core/store.ts"
import type { Connection, ConnectionState } from "../src/core/transport.ts"
import { cachedFile, cacheSettled, resetCacheConnection, storeFile } from "../src/core/meshCache.ts"
import { indexedDbIdle, until } from "./settle.ts"
import { FILE_INFO, UrdfSource } from "../src/core/urdfSource.ts"

;(globalThis as { DOMParser?: unknown }).DOMParser = DOMParser
const global = globalThis as { indexedDB?: IDBFactory }
const quietly = async (run: () => Promise<void>) => {
    const info = console.info
    console.info = () => {}
    try {
        await run()
    } finally {
        console.info = info
    }
}

/** a fresh, empty IndexedDB for one test, removed after it */
async function withIndexedDb(run: (factory: IDBFactory) => Promise<void>) {
    const factory = new IDBFactory()
    global.indexedDB = factory
    resetCacheConnection()
    try {
        await quietly(() => run(factory))
    } finally {
        // fake-indexeddb's work runs on its own tasks: all of it done
        await indexedDbIdle()
        delete global.indexedDB
        resetCacheConnection()
    }
}

/** a binary STL of one triangle */
function stl(): Uint8Array {
    const bytes = new Uint8Array(84 + 50)
    const view = new DataView(bytes.buffer)
    view.setUint32(80, 1, true)
    ;[0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((value, index) => view.setFloat32(84 + index * 4, value, true))
    return bytes
}

/** files.MeshFile's wire form: `<f64 ts><u32 uri length><uri><file bytes>` */
function meshInfo(uri: string, data: Uint8Array): Uint8Array {
    const name = new TextEncoder().encode(uri)
    const bytes = new Uint8Array(12 + name.length + data.length)
    new DataView(bytes.buffer).setUint32(8, name.length, true)
    bytes.set(name, 12)
    bytes.set(data, 12 + name.length)
    return bytes
}

const URI = "package://p/body.stl?hash=abc"
const urdfNaming = (uri: string, name = "r") => `<?xml version="1.0"?><robot name="${name}"><link name="base_link"><visual><geometry><mesh filename="${uri}"/></geometry></visual></link></robot>`

/** a page load: a UrdfSource on a fake connection, the URDF sent, the robot answering each /render_file_request with the file */
async function load(uri = URI, urdf = urdfNaming(uri)) {
    const requests: string[] = []
    const handlers = new Map<string, (message: { bytes: Uint8Array }) => void>()
    const connection = {
        client: {
            publisher: () => ({
                put(bytes: Uint8Array) {
                    const asked = new TextDecoder().decode(bytes)
                    if (asked.includes("package://")) {
                        requests.push(uri)
                        const meshFile = meshInfo(uri, stl())
                        queueMicrotask(() => handlers.get(FILE_INFO)?.({ bytes: meshFile }))
                    }
                },
                close() {},
            }),
        },
        status: new Store({ state: "connected" } as ConnectionState),
        subscribe(key: string, _options: unknown, onMessage: (message: { bytes: Uint8Array }) => void) {
            handlers.set(key, onMessage)
            return () => handlers.delete(key)
        },
    } as unknown as Connection
    const source = new UrdfSource(connection)
    const release = source.acquire()
    handlers.get(FILE_INFO)!({ bytes: meshInfo("*.urdf", new TextEncoder().encode(urdf)) })
    // the cache looked up, and the file drawn from it or the robot's reply
    await source.cacheLookup
    await until(source.state, (state) => state.meshesLoaded >= 1)
    const loaded = source.state.get().meshesLoaded
    release()
    return { requests, loaded }
}

Deno.test({ name: "a stored file is read back whole, under its hash" }, async () => {
    await withIndexedDb(async () => {
        const backing = new Uint8Array(1000).fill(7)
        await storeFile("package://p/a.stl", "h1", backing.subarray(10, 20))
        const cached = await cachedFile("package://p/a.stl")
        assertEquals(cached?.hash, "h1")
        assertEquals(cached?.data.byteLength, 10, "the view's bytes, not its backing buffer")
    })
})

Deno.test({ name: "a file that came on the first load is drawn from the cache on the next, without asking the robot" }, async () => {
    await withIndexedDb(async () => {
        const first = await load()
        assertEquals(first, { requests: [URI], loaded: 1 })
        // a reload, once the store's transaction commits: the page's connection to the database is gone, the database isn't
        await cacheSettled()
        resetCacheConnection()
        const second = await load()
        assertEquals(second, { requests: [], loaded: 1 })
    })
})

Deno.test({ name: "a file named without a hash is cached under the URDF's text: the same URDF draws it from the cache, a changed one asks" }, async () => {
    await withIndexedDb(async () => {
        const unhashed = "package://p/body.stl"
        assertEquals(await load(unhashed), { requests: [unhashed], loaded: 1 })
        await cacheSettled()
        resetCacheConnection()
        assertEquals(await load(unhashed), { requests: [], loaded: 1 })
        await cacheSettled()
        resetCacheConnection()
        assertEquals(await load(unhashed, urdfNaming(unhashed, "edited")), { requests: [unhashed], loaded: 1 })
    })
})

Deno.test({ name: "a tab holding the cache's old version open doesn't stall the load: it goes without a cache" }, async () => {
    await withIndexedDb(async (factory) => {
        const old = await new Promise<IDBDatabase>((resolve) => {
            const request = factory.open("dim-controller-files", 1)
            request.onsuccess = () => resolve(request.result)
        })
        // a stall would leave the load waiting on the cache forever: it finishes, having asked the robot
        assertEquals(await load(), { requests: [URI], loaded: 1 })
        old.close()
    })
})
