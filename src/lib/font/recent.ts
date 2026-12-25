import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval'
import { startHistory, type History } from '../edit/history'
import { guessFirmware, type Firmware } from '../symbols'
import type { LoadedFont } from './load'
import { packHistory, unpackHistory, type PackedHistory } from './pack'

/** Everything about an opened font that is kept in the browser. */
export interface FontDocument {
  name: string
  firmware: Firmware
  history: History
}

interface StoredFont extends PackedHistory {
  name: string
  firmware: Firmware
  savedAt: number
}

export interface RecentFont extends Pick<
  StoredFont,
  'name' | 'firmware' | 'tileWidth' | 'savedAt'
> {
  id: string
  /** Created or edited here, so there may be no file with it. */
  isWork: boolean
}

const MAX_RECENT = 8

let connection: UseStore | undefined
const store = () => (connection ??= createStore('osd-editor', 'recent-fonts'))

let queue: Promise<unknown> = Promise.resolve()

/** Runs the tasks one after another, so that the list never misses a save that has begun. */
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}

async function contentId(name: string, data: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return `${name}:${Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

async function readList(): Promise<RecentFont[]> {
  const fonts = await entries<string, StoredFont>(store())
  return fonts
    .map(([id, { name, firmware, tileWidth, savedAt, format, steps }]) => ({
      id,
      name,
      firmware,
      tileWidth,
      savedAt,
      isWork: format === 'new' || steps !== undefined,
    }))
    .toSorted((a, b) => b.savedAt - a.savedAt)
}

/**
 * An opened file is found again by its content. It gets an id of its own with the first edit, so
 * opening the same file later does not touch the edited font.
 */
async function write(id: string | null, { name, firmware, history }: FontDocument) {
  const packed = await packHistory(history)
  const known = id === null ? undefined : await get<StoredFont>(id, store())
  const nextId = !packed.steps
    ? await contentId(name, packed.data)
    : id !== null && known?.steps
      ? id
      : crypto.randomUUID()
  // Opening a font again keeps its date. The list is sorted by the first opening or last change.
  if (id === null && (await get(nextId, store()))) return nextId

  const stored: StoredFont = { ...packed, name, firmware, savedAt: Date.now() }
  await set(nextId, stored, store())
  if (id !== null && id !== nextId) await del(id, store())
  const extra = (await readList()).slice(MAX_RECENT).filter((font) => !font.isWork)
  await Promise.all(extra.map((font) => del(font.id, store())))
  return nextId
}

export type SaveFont = (font: FontDocument) => Promise<boolean>

/** Returns a function that saves one font. It gives false when the browser cannot store it. */
export function createAutosave(recent?: { id: string } & FontDocument): SaveFont {
  let id = recent?.id ?? null
  let latest: FontDocument | undefined = recent
  let isWaiting = false
  let saving = Promise.resolve(true)

  return (font) => {
    const isSame =
      latest?.history === font.history &&
      latest.firmware === font.firmware &&
      latest.name === font.name
    latest = font
    if (isSame || isWaiting) return saving
    isWaiting = true
    saving = inOrder(async () => {
      isWaiting = false
      id = await write(id, latest!)
      return true
    }).catch(() => false)
    return saving
  }
}

export function addRecent({ name, font, firmware, recent }: LoadedFont) {
  if (recent) return
  void createAutosave()({
    name,
    firmware: firmware ?? guessFirmware(name, font),
    history: startHistory(font),
  })
}

export const listRecent = () => inOrder(readList)

export const loadRecent = (id: string): Promise<LoadedFont | null> =>
  inOrder(async () => {
    const stored = await get<StoredFont>(id, store())
    if (!stored) return null
    const { name, firmware } = stored
    const history = await unpackHistory(stored)
    return { name, firmware, font: history.present, recent: { id, history } }
  })

export const removeRecent = (id: string) => inOrder(() => del(id, store()))
