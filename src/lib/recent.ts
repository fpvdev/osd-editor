import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval'

const MAX_RECENT = 8

interface StoredBase {
  name: string
  savedAt: number
}

export interface RecentItem {
  id: string
  name: string
  savedAt: number
  /** Created or edited here, so there may be no file with it. */
  isWork: boolean
}

export type Save<Document> = (document: Document) => Promise<boolean>

interface RecentOptions<Document, Stored, Item> {
  database: string
  storeName: string
  pack: (document: Document) => Promise<Omit<Stored, 'savedAt'>>
  /** Tells opened files apart. */
  content: (stored: Omit<Stored, 'savedAt'>) => ArrayBuffer
  isEdited: (stored: Omit<Stored, 'savedAt'>) => boolean
  toItem: (stored: Stored) => Item
  isSame: (a: Document, b: Document) => boolean
}

async function contentId(name: string, data: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return `${name}:${Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

/** Keeps the opened and edited documents of one kind in the browser. */
export function createRecent<
  Document,
  Stored extends StoredBase,
  Item extends Omit<RecentItem, 'id'>,
>(options: RecentOptions<Document, Stored, Item>) {
  const { database, storeName, pack, content, isEdited, toItem, isSame } = options
  let connection: UseStore | undefined
  const store = () => (connection ??= createStore(database, storeName))

  let queue: Promise<unknown> = Promise.resolve()

  /** Runs the tasks one after another, so that the list never misses a save that has begun. */
  function inOrder<T>(task: () => Promise<T>): Promise<T> {
    const result = queue.then(task)
    queue = result.catch(() => {})
    return result
  }

  async function readList(): Promise<(Item & { id: string })[]> {
    const stored = await entries<string, Stored>(store())
    return stored
      .map(([id, item]) => ({ ...toItem(item), id }))
      .toSorted((a, b) => b.savedAt - a.savedAt)
  }

  /**
   * An opened file is found again by its content. It gets an id of its own with the first edit, so
   * opening the same file later does not touch the edited document.
   */
  async function write(id: string | null, document: Document) {
    const packed = await pack(document)
    const known = id === null ? undefined : await get<Stored>(id, store())
    const nextId = !isEdited(packed)
      ? await contentId(packed.name, content(packed))
      : id !== null && known && isEdited(known)
        ? id
        : crypto.randomUUID()
    // Opening again keeps the date. The list is sorted by the first opening or last change.
    if (id === null && (await get(nextId, store()))) return nextId

    await set(nextId, { ...packed, savedAt: Date.now() }, store())
    if (id !== null && id !== nextId) await del(id, store())
    const extra = (await readList()).slice(MAX_RECENT).filter(({ isWork }) => !isWork)
    await Promise.all(extra.map((item) => del(item.id, store())))
    return nextId
  }

  return {
    /** Returns a function that saves one document. It gives false when the browser cannot. */
    createAutosave(recent?: { id: string } & Document): Save<Document> {
      let id = recent?.id ?? null
      let latest: Document | undefined = recent
      let isWaiting = false
      let saving = Promise.resolve(true)

      return (document) => {
        const isUnchanged = latest !== undefined && isSame(latest, document)
        latest = document
        if (isUnchanged || isWaiting) return saving
        isWaiting = true
        saving = inOrder(async () => {
          isWaiting = false
          id = await write(id, latest!)
          return true
        }).catch(() => false)
        return saving
      }
    },
    /** Returns the id, or null when the browser cannot store the document. */
    add: (document: Document) => inOrder(() => write(null, document)).catch(() => null),
    load: (id: string) => inOrder(() => get<Stored>(id, store())),
    list: () => inOrder(readList),
    remove: (id: string) => inOrder(() => del(id, store())),
  }
}
