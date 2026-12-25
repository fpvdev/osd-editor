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
  /** Tells whether the new document takes the place of a stored one. */
  isRepeated?: (stored: Stored, added: Omit<Stored, 'savedAt'>) => boolean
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
  const { database, storeName, pack, content, isEdited, toItem, isSame, isRepeated } = options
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

  const put = (id: string, packed: Omit<Stored, 'savedAt'>) =>
    set(id, { ...packed, savedAt: Date.now() }, store())

  async function removeOldFiles() {
    const items = await readList()
    const oldFiles = items.slice(MAX_RECENT).filter((item) => !item.isWork)

    await Promise.all(oldFiles.map((item) => del(item.id, store())))
  }

  /**
   * An opened file gets an id from its content, so it is found again. With the first edit it gets
   * an id of its own, so opening the same file later does not touch the edited document.
   */
  async function chooseId(currentId: string | null, packed: Omit<Stored, 'savedAt'>) {
    if (!isEdited(packed)) {
      return contentId(packed.name, content(packed))
    }

    if (currentId !== null) {
      const current = await get<Stored>(currentId, store())

      if (current && isEdited(current)) {
        return currentId
      }
    }

    return crypto.randomUUID()
  }

  async function findRepeated(packed: Omit<Stored, 'savedAt'>) {
    if (!isRepeated) {
      return []
    }

    const stored = await entries<string, Stored>(store())

    return stored.filter(([, item]) => isRepeated(item, packed)).map(([id]) => id)
  }

  /** Opening a file again keeps its date, because the list is sorted by the first opening. */
  async function addDocument(document: Document) {
    const packed = await pack(document)
    const id = await chooseId(null, packed)
    const repeated = await findRepeated(packed)

    if (repeated.length > 0) {
      await put(id, packed)
      await Promise.all(repeated.filter((old) => old !== id).map((old) => del(old, store())))

      return id
    }

    const isKnown = (await get(id, store())) !== undefined

    if (!isKnown) {
      await put(id, packed)
      await removeOldFiles()
    }

    return id
  }

  async function updateDocument(currentId: string, document: Document) {
    const packed = await pack(document)
    const id = await chooseId(currentId, packed)

    await put(id, packed)

    if (id !== currentId) {
      await del(currentId, store())
    }

    await removeOldFiles()

    return id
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

        if (isUnchanged || isWaiting) {
          return saving
        }

        isWaiting = true

        saving = inOrder(async () => {
          isWaiting = false
          // More edits can come while this save waits for its turn.
          const newest = latest!

          id = id === null ? await addDocument(newest) : await updateDocument(id, newest)

          return true
        }).catch(() => false)

        return saving
      }
    },
    /** Returns the id, or null when the browser cannot store the document. */
    add: (document: Document) => inOrder(() => addDocument(document)).catch(() => null),
    load: (id: string) => inOrder(() => get<Stored>(id, store())),
    list: () => inOrder(readList),
    remove: (id: string) => inOrder(() => del(id, store())),
  }
}
