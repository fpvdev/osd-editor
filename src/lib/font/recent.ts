import { createStore, del, entries, get, set, type UseStore } from 'idb-keyval'
import { guessFirmware, type Firmware } from '../symbols'
import type { LoadedFont } from './load'
import { TILE_SIZES, type FontFormat, type OsdFont } from './types'

interface PackedFont {
  format: FontFormat
  tileWidth: number
  /** Gzipped glyphs, one after another. */
  data: ArrayBuffer
}

interface StoredFont extends PackedFont {
  name: string
  firmware: Firmware
  savedAt: number
}

export interface RecentFont extends Pick<
  StoredFont,
  'name' | 'firmware' | 'tileWidth' | 'savedAt'
> {
  id: string
}

const MAX_RECENT = 8

let connection: UseStore | undefined
const store = () => (connection ??= createStore('osd-editor', 'recent-fonts'))

const pipe = (data: BlobPart, transform: CompressionStream | DecompressionStream) =>
  new Response(new Blob([data]).stream().pipeThrough(transform)).arrayBuffer()

export async function packFont({ format, tile, glyphs }: OsdFont): Promise<PackedFont> {
  const size = tile.width * tile.height * 4
  const pixels = new Uint8Array(size * glyphs.length)
  glyphs.forEach((glyph, index) => pixels.set(glyph, index * size))
  return {
    format,
    tileWidth: tile.width,
    data: await pipe(pixels, new CompressionStream('gzip')),
  }
}

export async function unpackFont({ format, tileWidth, data }: PackedFont): Promise<OsdFont> {
  const tile = TILE_SIZES.find(({ width }) => width === tileWidth) ?? TILE_SIZES[0]
  const pixels = new Uint8ClampedArray(await pipe(data, new DecompressionStream('gzip')))
  const size = tile.width * tile.height * 4
  const glyphs = Array.from({ length: pixels.length / size }, (_, index) =>
    pixels.slice(index * size, (index + 1) * size),
  )
  return { format, tile, glyphs }
}

async function contentId(name: string, data: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return `${name}:${Array.from(hash, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export async function listRecent(): Promise<RecentFont[]> {
  const fonts = await entries<string, StoredFont>(store())
  return fonts
    .map(([id, { name, firmware, tileWidth, savedAt }]) => ({
      id,
      name,
      firmware,
      tileWidth,
      savedAt,
    }))
    .toSorted((a, b) => b.savedAt - a.savedAt)
}

/**
 * Opening a stored font again keeps its date, so the list is sorted by the first opening or the
 * last change. Returns null when the browser does not let the app store data.
 */
export async function saveRecent(
  { name, font, firmware = guessFirmware(name, font) }: LoadedFont,
  replacedId?: string | null,
): Promise<string | null> {
  try {
    const packed = await packFont(font)
    const id = await contentId(name, packed.data)
    const known = await get<StoredFont>(id, store())
    if (!known || (replacedId && known.firmware !== firmware)) {
      const stored: StoredFont = { ...packed, name, firmware, savedAt: Date.now() }
      await set(id, stored, store())
    }
    if (replacedId && replacedId !== id) await removeRecent(replacedId)
    const extra = (await listRecent()).slice(MAX_RECENT)
    await Promise.all(extra.map((font) => removeRecent(font.id)))
    return id
  } catch {
    return null
  }
}

export async function loadRecent(id: string): Promise<LoadedFont | null> {
  const stored = await get<StoredFont>(id, store())
  if (!stored) return null
  return { name: stored.name, firmware: stored.firmware, font: await unpackFont(stored) }
}

export const removeRecent = (id: string) => del(id, store())
