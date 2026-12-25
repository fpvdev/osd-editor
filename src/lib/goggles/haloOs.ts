import type { Adb } from '@yume-chan/adb'

import type { Firmware } from '../symbols'

import { ask, isAtLeast, replaceFiles } from './adb'
import { GogglesError, type FontFile } from './types'

const FOLDER = '/blackbox/halo'
/** Older versions do not read PNG fonts. */
const OLDEST_VERSION = '0.9.147'

/** The goggles have a font of their own for every firmware. */
const FONT_FOLDERS: Record<Firmware, string> = {
  betaflight: `${FOLDER}/fonts/bf_custom`,
  inav: `${FOLDER}/fonts/inav_custom`,
  ardupilot: `${FOLDER}/fonts/ardu_custom`,
}

async function checkVersion(adb: Adb) {
  const answer = await ask(adb, `cat ${FOLDER}/.halo_version 2>/dev/null`)
  const version = /\d+(\.\d+)+/.exec(answer)?.[0]

  if (!version) {
    throw new GogglesError('HaloOS was not found on these goggles.')
  }

  if (!isAtLeast(version, OLDEST_VERSION)) {
    throw new GogglesError(
      `The goggles have HaloOS ${version}, and this needs ${OLDEST_VERSION} or newer. Update HaloOS and try again.`,
    )
  }
}

export async function installHaloOsFont(adb: Adb, firmware: Firmware, files: FontFile[]) {
  await checkVersion(adb)
  await replaceFiles(adb, FONT_FOLDERS[firmware], files, 'font_*')
}
