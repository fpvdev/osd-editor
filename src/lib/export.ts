import { zipSync, type Zippable } from 'fflate'

import { resizeFont } from './font/convert'
import { encodeAvatar, encodeBin, encodeHdzero } from './font/encode'
import {
  FHD_TILE,
  GLYPHS_PER_PAGE,
  HD_TILE,
  pageCount,
  type OsdFont,
  type TileSize,
} from './font/types'
import type { GogglesFile } from './goggles/haloOs'
import type { Firmware } from './symbols'

/** `wtfos-bin` is wtfos with msp-osd older than 0.12. */
export type ExportTarget = 'walksnail' | 'hdzero' | 'wtfos' | 'wtfos-bin' | 'haloos'

interface ExportFile {
  /** From the root of the SD card. */
  path: string
  tile: TileSize
  /** Gets the font in the size of the tile. */
  encode: (font: OsdFont) => Uint8Array
}

/** msp-osd before 0.12 keeps every page in a file of its own and reads two. */
const BIN_PAGES = 2

const BIN_IDS: Record<Firmware, string> = { betaflight: 'bf', inav: 'inav', ardupilot: 'ardu' }

const FLIGHT_CONTROLLER_IDS: Record<Firmware, string> = {
  betaflight: 'BTFL',
  inav: 'INAV',
  ardupilot: 'ARDU',
}

/** What the export adds to a name, and the number browsers add to repeated downloads. */
const EXPORT_SUFFIX = /_(walksnail|hdzero|wtfos|haloos)( ?\(\d+\))?(?=\.zip$)/i

/** Keeps names safe for the SD card and for the section titles of font_update.ini. */
export const cleanName = (name: string) =>
  name
    .replace(EXPORT_SUFFIX, '')
    .replace(/\.[a-z]+$/i, '')
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'My_font'

const walksnailIni = (name: string) =>
  [
    '[config]',
    'count=1',
    `1=${name}`,
    '',
    `[${name}]`,
    'fcid=',
    `font_width_720=${HD_TILE.width}`,
    `font_height_720=${HD_TILE.height}`,
    `font_width_1080=${FHD_TILE.width}`,
    `font_height_1080=${FHD_TILE.height}`,
    `imgname_720=${name}_24.png`,
    `imgname_1080=${name}_36.png`,
    'x_offset=0',
    'y_offset=0',
    '',
  ].join('\r\n')

/** The goggles always read two pages of an INAV font. */
function withInavPages(font: OsdFont, firmware: Firmware): OsdFont {
  const missing = 2 * GLYPHS_PER_PAGE - font.glyphs.length

  if (firmware !== 'inav' || missing <= 0) {
    return font
  }

  const blank = new Uint8ClampedArray(font.tile.width * font.tile.height * 4)

  return { ...font, glyphs: [...font.glyphs, ...Array<Uint8ClampedArray>(missing).fill(blank)] }
}

/** The files that HaloOS keeps on the goggles. */
export function haloOsFiles(font: OsdFont, firmware: Firmware): GogglesFile[] {
  const complete = withInavPages(font, firmware)

  return [HD_TILE, FHD_TILE].map((tile) => ({
    name: `font_${tile.width}x${tile.height}.png`,
    bytes: encodeAvatar(resizeFont(complete, tile)),
  }))
}

function binFiles(firmware: Firmware, pages: number): ExportFile[] {
  const name = `font_${BIN_IDS[firmware]}`
  const count = firmware === 'inav' ? BIN_PAGES : Math.min(pages, BIN_PAGES)

  return [HD_TILE, FHD_TILE].flatMap((tile) =>
    Array.from({ length: count }, (_, page) => ({
      path: `${name}${tile === HD_TILE ? '_hd' : ''}${page > 0 ? `_${page + 1}` : ''}.bin`,
      tile,
      encode: (font: OsdFont) => encodeBin(font, page),
    })),
  )
}

/** The font files of a package. */
export function exportFiles(
  target: ExportTarget,
  firmware: Firmware,
  name: string,
  pages: number,
): ExportFile[] {
  const id = FLIGHT_CONTROLLER_IDS[firmware]

  switch (target) {
    case 'walksnail':
      return [
        { path: `userfont/${name}_24.png`, tile: HD_TILE, encode: encodeAvatar },
        { path: `userfont/${name}_36.png`, tile: FHD_TILE, encode: encodeAvatar },
      ]
    case 'hdzero':
      return [
        { path: `resource/OSD/FC/${id}_000.bmp`, tile: HD_TILE, encode: encodeHdzero },
        { path: `resource/OSD/FC/${id}_FHD_000.bmp`, tile: FHD_TILE, encode: encodeHdzero },
      ]
    case 'wtfos':
    case 'haloos':
      return [
        { path: `font_${id.toLowerCase()}_hd.png`, tile: HD_TILE, encode: encodeAvatar },
        { path: `font_${id.toLowerCase()}.png`, tile: FHD_TILE, encode: encodeAvatar },
      ]
    case 'wtfos-bin':
      return binFiles(firmware, pages)
  }
}

/** Builds a ZIP to unpack into the root of the goggles SD card. */
export function buildPackage(
  target: ExportTarget,
  font: OsdFont,
  firmware: Firmware,
  name: string,
): Uint8Array {
  const isDji = target !== 'walksnail' && target !== 'hdzero'
  const complete = isDji ? withInavPages(font, firmware) : font
  const hd = resizeFont(complete, HD_TILE)
  const fhd = resizeFont(complete, FHD_TILE)
  const files: Zippable = {}

  for (const { path, tile, encode } of exportFiles(target, firmware, name, pageCount(font))) {
    files[path] = encode(tile === HD_TILE ? hd : fhd)
  }

  if (target === 'walksnail') {
    files['userfont/font_update.ini'] = new TextEncoder().encode(walksnailIni(name))
  }

  const isCompressed = target !== 'hdzero' && target !== 'wtfos-bin'

  return zipSync(files, { level: isCompressed ? 0 : 6 })
}

export function download(bytes: Uint8Array, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }))
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
