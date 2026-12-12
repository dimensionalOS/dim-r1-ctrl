// Preloaded by `deno task test`: each test run gets its own in-memory localStorage. Deno's own is a file shared by every
// run of this folder, so two runs at once (or a leftover from an earlier one) changed each other's saved settings.
class MemoryStorage implements Storage {
    #items = new Map<string, string>()
    get length() {
        return this.#items.size
    }
    key(index: number) {
        return [...this.#items.keys()][index] ?? null
    }
    getItem(key: string) {
        return this.#items.get(key) ?? null
    }
    setItem(key: string, value: string) {
        this.#items.set(key, String(value))
    }
    removeItem(key: string) {
        this.#items.delete(key)
    }
    clear() {
        this.#items.clear()
    }
}

Object.defineProperty(globalThis, "localStorage", { value: new MemoryStorage(), configurable: true, enumerable: true })
