import { expect, it } from 'vitest'

import { symbolName, type Firmware } from '../index'

it.each<[Firmware, number, string | null]>([
  ['ardupilot', 0x23, 'Flap'],
  ['ardupilot', 0xe1, 'Airspeed'],
  ['ardupilot', 0xe5, 'Waypoint number'],
  ['ardupilot', 0x96, 'Battery empty'],
  ['ardupilot', 0xc3, 'Digit with trailing dot 3'],
  ['ardupilot', 0x4b, 'Character K / Kilo'],
  ['inav', 0x23, 'Character #'],
  ['inav', 0x13c, 'Arrow up'],
  ['inav', 0x1d8, 'Large pilot logo 1'],
  ['betaflight', 0x90, 'Battery full'],
  ['betaflight', 0x190, 'Battery full'],
  ['betaflight', 0x41, 'Character A'],
  ['betaflight', 0x77, null],
])('names %s glyph %i', (firmware, index, name) => {
  expect(symbolName(firmware, index)).toBe(name)
})
