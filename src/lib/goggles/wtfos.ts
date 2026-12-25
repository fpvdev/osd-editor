import type { Adb } from '@yume-chan/adb'

import type { Firmware } from '../symbols'

import { ask, isAtLeast, replaceFiles } from './adb'
import { GogglesError, type FontFile } from './types'

const FONT_FOLDER = '/blackbox'
const CARD = '/storage/sdcard0'
/** Older versions do not read PNG and prefer the built-in fonts to this folder. */
const OLDEST_VERSION = '0.12'

/** The names that msp-osd looks for. */
const FONT_NAMES: Record<Firmware, RegExp> = {
  betaflight: /^font_(btfl|bf)(_hd)?\.png$/i,
  inav: /^font_inav(_hd)?\.png$/i,
  ardupilot: /^font_ardu(_hd)?\.png$/i,
}

async function checkVersion(adb: Adb) {
  // The first file sets the paths that the packages of wtfos need.
  const status = await ask(adb, '. /etc/mkshrc; /opt/bin/opkg status msp-osd 2>/dev/null')
  const version = /^Version:\s*(\d+(\.\d+)+)/m.exec(status)?.[1]

  if (!version) {
    throw new GogglesError(
      'msp-osd was not found on these goggles. Install it with the wtfos configurator and try again.',
    )
  }

  if (/^Architecture:.*airside/m.test(status)) {
    throw new GogglesError('This is an air unit. Connect the goggles, because they draw the OSD.')
  }

  if (!isAtLeast(version, OLDEST_VERSION)) {
    throw new GogglesError(
      `The goggles have msp-osd ${version}, and this needs ${OLDEST_VERSION} or newer. Update it with the wtfos configurator, or write the font to the card.`,
    )
  }
}

/** Returns the fonts on the card that the goggles use instead of the new one. */
export async function installWtfosFont(
  adb: Adb,
  firmware: Firmware,
  files: FontFile[],
): Promise<string[]> {
  await checkVersion(adb)
  await replaceFiles(adb, FONT_FOLDER, files)

  const names = (await ask(adb, `ls ${CARD} 2>/dev/null`)).split(/\s+/)

  return names.filter((name) => FONT_NAMES[firmware].test(name))
}
