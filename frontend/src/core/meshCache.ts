// Mesh and splat files kept in IndexedDB across reloads, the 200 used most recently. A URDF names each file as a URL
// carrying its content hash (`package://pkg/mesh.stl?hash=<sha256>`): an entry is keyed by the URL without its query
// and used only while its hash is the one the URDF names, so nothing stale is ever drawn. A name without one is
// stored under the URDF text's hash instead (core/urdfSource.ts).
// When each was last used is kept apart from the file, so marking a read doesn't rewrite a 30 MB file, and reads are
// read-only transactions, which run side by side.
const DB_NAME = "dim-controller-files"
/** the old per-URDF cache, replaced by this one */
const OLD_DB_NAME = "dim-controller-meshes"
export const MAX_CACHED_FILES = 200

/** One line about the model's files in the console ([mesh-cache] …), to see on a phone what came from the cache and when. */
export const meshLog = (...args: unknown[]) => console.info("[mesh-cache]", ...args)
const megabytes = (bytes: number) => `${(bytes / 1e6).toFixed(1)} MB`

export interface CachedFile {
    hash: string
    data: Uint8Array
}

/** `package://pkg/a.stl?hash=ab12` → { base: "package://pkg/a.stl", hash: "ab12" }; no ?hash= (or an empty one) → hash null. */
export function splitHash(uri: string): { base: string; hash: string | null } {
    const question = uri.indexOf("?")
    if (question < 0) {
        return { base: uri, hash: null }
    }
    const hash = new URLSearchParams(uri.slice(question + 1)).get("hash")
    return { base: uri.slice(0, question), hash: hash || null }
}

let database: Promise<IDBDatabase | null> | null = null
/** forgets the open database (tests) */
export function resetCacheConnection() {
    database = null
}

/** cache work not yet finished: a write's transaction, the "used" mark of a read, the old cache's deletion */
const unfinished = new Set<Promise<unknown>>()
/** Counts `work` as cache work until it settles (cacheSettled waits for it). */
export function cacheWork<T>(work: Promise<T>): Promise<T> {
    unfinished.add(work)
    work.finally(() => unfinished.delete(work)).catch(() => {})
    return work
}
/** settles once an IndexedDB request or transaction is done, however it ends */
const ended = (target: IDBRequest | IDBTransaction, events: string[]) =>
    cacheWork(new Promise<void>((resolve) => events.forEach((event) => target.addEventListener(event, () => resolve()))))
/** Resolves once every cache write, read mark and deletion started so far has finished (tests). */
export async function cacheSettled(): Promise<void> {
    while (unfinished.size) {
        await Promise.allSettled([...unfinished])
    }
}
function openCache(): Promise<IDBDatabase | null> {
    database ??= new Promise((resolve) => {
        try {
            ended(indexedDB.deleteDatabase(OLD_DB_NAME), ["success", "error", "blocked"])
            // version 2: "used" (URL → Date.now()) apart from "files" (URL → CachedFile); version 1's files kept `used` inside
            const request = indexedDB.open(DB_NAME, 2)
            // still open after "blocked": it finishes once the other tab lets go
            ended(request, ["success", "error"])
            request.onupgradeneeded = () => {
                const db = request.result
                for (const name of [...db.objectStoreNames]) {
                    db.deleteObjectStore(name)
                }
                db.createObjectStore("files")
                db.createObjectStore("used")
            }
            request.onsuccess = () => {
                // a newer page's upgrade isn't held up by this one: it lets go (and goes without a cache from then on)
                request.result.onversionchange = () => {
                    request.result.close()
                    database = Promise.resolve(null)
                }
                resolve(request.result)
            }
            request.onerror = () => {
                meshLog("no cache: can't open IndexedDB:", request.error)
                resolve(null)
            }
            // another tab still has the old version open: this load goes without a cache rather than waiting on it
            request.onblocked = () => {
                meshLog("no cache this load: another tab holds the cache's old version open")
                resolve(null)
            }
        } catch (error) {
            meshLog("no cache: IndexedDB unavailable:", error)
            // no IndexedDB (a private window, tests): no cache
            resolve(null)
        }
    })
    return database
}

/** The cached file for this URL (without its query), marked as just used; null if none. */
export async function cachedFile(base: string): Promise<CachedFile | null> {
    const db = await openCache()
    return new Promise((resolve) => {
        try {
            const request = db!.transaction("files", "readonly").objectStore("files").get(base)
            request.onsuccess = () => {
                const entry = request.result as CachedFile | undefined
                if (!entry || !(entry.data instanceof Uint8Array)) {
                    resolve(null)
                    return
                }
                const mark = db!.transaction("used", "readwrite")
                ended(mark, ["complete", "abort", "error"])
                mark.objectStore("used").put(Date.now(), base)
                resolve(entry)
            }
            request.onerror = () => resolve(null)
        } catch {
            resolve(null)
        }
    })
}

/** Keeps a file under its URL (without its query) and hash, evicting the least recently used past MAX_CACHED_FILES;
 * resolves once that's committed (or failed). */
export function storeFile(base: string, hash: string, data: Uint8Array): Promise<void> {
    return cacheWork(storeFileNow(base, hash, data))
}

async function storeFileNow(base: string, hash: string, data: Uint8Array) {
    const db = await openCache()
    try {
        const transaction = db!.transaction(["files", "used"], "readwrite")
        const committed = ended(transaction, ["complete", "abort", "error"])
        const [files, used] = [transaction.objectStore("files"), transaction.objectStore("used")]
        const started = performance.now()
        transaction.oncomplete = () => meshLog(`stored ${base.split("/").pop()} (${megabytes(data.byteLength)}) in ${Math.round(performance.now() - started)} ms`)
        transaction.onabort = () => meshLog(`storing ${base} failed:`, transaction.error)
        files.put({ hash, data } satisfies CachedFile, base)
        used.put(Date.now(), base)
        const keys = used.getAllKeys()
        const times = used.getAll()
        times.onsuccess = () => {
            const oldestFirst = keys.result.map((key, index) => ({ key, at: times.result[index] as number })).sort((a, b) => a.at - b.at)
            for (const { key } of oldestFirst.slice(0, Math.max(0, oldestFirst.length - MAX_CACHED_FILES))) {
                files.delete(key)
                used.delete(key)
            }
        }
        await committed
    } catch (error) {
        // full or unavailable: the next load asks the robot again
        meshLog(`storing ${base} failed:`, error)
    }
}
