import type { ExportTarget } from '../export'

import { canUseCard } from './card'
import { canUseUsb } from './usb'

/** How a font gets to the goggles without a ZIP. */
export type WriteWay = 'usb' | 'card'

/** The main way goes last, next to the edge of the dialog. */
const WAYS: Record<ExportTarget, WriteWay[]> = {
  walksnail: ['card'],
  hdzero: ['card'],
  wtfos: ['card', 'usb'],
  'wtfos-bin': ['card'],
  haloos: ['usb'],
}

/** The ways that work in this browser. */
export const waysFor = (target: ExportTarget) =>
  WAYS[target].filter((way) => (way === 'usb' ? canUseUsb() : canUseCard()))

const CARD_STEPS = [
  'Put the SD card into the card reader',
  'Choose the card, not a folder on it',
  'Allow the browser to save changes',
]

const HALOOS_STEPS = [
  'Update HaloOS to 0.9.147 or newer',
  'Choose a mode with ADB under HaloOS › USB Mode',
  'Connect the goggles with a USB cable',
  'Close DJI Assistant 2',
]

const WTFOS_STEPS: Record<WriteWay, string> = {
  usb: 'Goggles: close DJI Assistant 2 and the wtfos configurator',
  card: 'Card: choose it, not a folder on it',
}

/** What to do before writing. */
export function stepsBefore(target: ExportTarget, ways: WriteWay[]): string[] {
  if (ways.length === 0) {
    return []
  }

  switch (target) {
    case 'haloos':
      return HALOOS_STEPS
    case 'wtfos':
      return ways.map((way) => WTFOS_STEPS[way])
    default:
      return CARD_STEPS
  }
}

export function describeExport(target: ExportTarget, ways: WriteWay[]) {
  if (target === 'haloos') {
    return ways.length > 0
      ? 'Write the font to the goggles over USB, or load the files of the ZIP with the Halo app.'
      : 'Open this page in Chrome or Edge to write the font over USB, or load the files of the ZIP with the Halo app.'
  }

  if (ways.length > 1) {
    return 'Write the font to the goggles over USB or to their SD card, or unpack the ZIP into its root.'
  }

  return ways.includes('card')
    ? 'Write the font to the goggles SD card, or unpack the ZIP into its root.'
    : 'Unpack the ZIP into the root of the goggles SD card.'
}
