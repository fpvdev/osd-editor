import { unzipSync } from 'fflate'

import { fontTile } from './parse'
import type { TileSize } from './types'

export interface FontFile {
  /** May include folders. */
  path: string
  /** Name of the ZIP the file comes from. */
  archive?: string
  bytes: Uint8Array
}

export interface ArchivedFont {
  name: string
  archive?: string
  folder: string
  tile: TileSize
  /** More than one for a font that is split into page files. */
  files: Uint8Array[]
}

const MAX_FILE_SIZE = 16 * 1024 * 1024
const FONT_FILE = /\.(png|bmp|bin)$/i
const HIDDEN = /(^|\/)(\.|__MACOSX\/)/
const SIZE_IN_NAME = /_(24|36|hd|fhd)(?=[_.])/i
const PAGE_IN_NAME = /_[2-4](?=\.bin$)/i

export const isZip = (bytes: Uint8Array) =>
  [0x50, 0x4b, 0x03, 0x04].every((byte, index) => bytes[index] === byte)

export function unzipFonts(bytes: Uint8Array, archive: string): FontFile[] {
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      FONT_FILE.test(name) && !HIDDEN.test(name) && originalSize <= MAX_FILE_SIZE,
  })

  return Object.entries(files).map(([path, content]) => ({ path, archive, bytes: content }))
}

/** Skips other images and keeps the larger one of the 720p and the 1080p version. */
export function findFonts(files: FontFile[]): ArchivedFont[] {
  const fonts = new Map<string, ArchivedFont>()

  const sorted = files.toSorted(
    (a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path),
  )

  for (const { path, archive, bytes } of sorted) {
    const tile = fontTile(bytes)

    if (!tile) {
      continue
    }

    const slash = path.lastIndexOf('/')
    const [folder, name] = [path.slice(0, Math.max(0, slash)), path.slice(slash + 1)]
    const title = name.replace(PAGE_IN_NAME, '').replace(SIZE_IN_NAME, '')
    const key = `${archive}/${folder}/${title}`.toLowerCase()
    const known = fonts.get(key)

    if (!known || tile.width > known.tile.width) {
      fonts.set(key, { name, archive, folder, tile, files: [bytes] })
    } else if (tile === known.tile && PAGE_IN_NAME.test(name)) {
      known.files.push(bytes)
    }
  }

  return [...fonts.values()].toSorted(
    (a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name),
  )
}
