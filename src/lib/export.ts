import { zipSync, type Zippable } from 'fflate'

import { resizeFont } from './font/convert'
import { encodeAvatar, encodeHdzero } from './font/encode'
import { FHD_TILE, HD_TILE, type OsdFont } from './font/types'
import type { Firmware } from './symbols'

export type ExportTarget = 'walksnail' | 'hdzero' | 'wtfos'

const FLIGHT_CONTROLLER_IDS: Record<Firmware, string> = {
  betaflight: 'BTFL',
  inav: 'INAV',
  ardupilot: 'ARDU',
}

/** What the export adds to a name, and the number browsers add to repeated downloads. */
const EXPORT_SUFFIX = /_(walksnail|hdzero|wtfos)( ?\(\d+\))?(?=\.zip$)/i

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

/** Paths on the SD card, for the 720p and the 1080p file. */
export function exportPaths(target: ExportTarget, firmware: Firmware, name: string) {
  const id = FLIGHT_CONTROLLER_IDS[firmware]

  switch (target) {
    case 'walksnail':
      return [`userfont/${name}_24.png`, `userfont/${name}_36.png`]
    case 'hdzero':
      return [`resource/OSD/FC/${id}_000.bmp`, `resource/OSD/FC/${id}_FHD_000.bmp`]
    case 'wtfos':
      return [`font_${id.toLowerCase()}_hd.png`, `font_${id.toLowerCase()}.png`]
  }
}

/** Builds a ZIP to unpack into the root of the goggles SD card. */
export function buildPackage(
  target: ExportTarget,
  font: OsdFont,
  firmware: Firmware,
  name: string,
): Uint8Array {
  const encodeFont = target === 'hdzero' ? encodeHdzero : encodeAvatar
  const [hdPath, fhdPath] = exportPaths(target, firmware, name)

  const files: Zippable = {
    [hdPath]: encodeFont(resizeFont(font, HD_TILE)),
    [fhdPath]: encodeFont(resizeFont(font, FHD_TILE)),
  }

  if (target === 'walksnail') {
    files['userfont/font_update.ini'] = new TextEncoder().encode(walksnailIni(name))
  }

  return zipSync(files, { level: target === 'hdzero' ? 6 : 0 })
}

export function download(bytes: Uint8Array, fileName: string, type: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }))
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
