import { firmwareName, readCommands } from '../cli'
import type { Firmware } from '../symbols'

/** Finds which firmware the text of a layout is for. */
export function detectFirmware(source: string): Firmware {
  const name = firmwareName(source)

  if (name) {
    return name
  }

  const settings = [...readCommands(source).keys()]

  if (settings.some((setting) => setting.startsWith('osd_layout '))) {
    return 'inav'
  }

  return settings.some((setting) => /^osd_\w+_pos$/.test(setting)) ? 'betaflight' : 'ardupilot'
}
