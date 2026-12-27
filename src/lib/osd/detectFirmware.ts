import { firmwareName, readCommands } from '../cli'
import type { Firmware } from '../symbols'

export type LayoutFirmware = Exclude<Firmware, 'betaflight'>

/** Finds which firmware the text of a layout is for. */
export function detectFirmware(source: string): LayoutFirmware {
  const isInav =
    firmwareName(source) === 'inav' ||
    [...readCommands(source).keys()].some((name) => name.startsWith('osd_layout '))

  return isInav ? 'inav' : 'ardupilot'
}
