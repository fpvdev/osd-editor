import {
  createAnalogDisplay,
  createDisplay,
  HD_53,
  type CameraId,
  type Display,
  type Grid,
  type VideoSystem,
} from '../osd/display'
import { clamp } from '../osd/firmware'
import { HD_50, HD_60, HDZERO_PLACE, SD, WTFOS_50, WTFOS_60 } from '../osd/goggles'
import type { GogglesOptions } from '../osd/model'
import type { Firmware } from '../symbols'
import type { Changes } from '../values'

import { param, type Params } from './params'

const HDZERO = [
  createDisplay({
    ...HDZERO_PLACE,
    visible: { x: 0, y: 0, columns: 30, rows: 16 },
    isStretched: true,
  }),
  createDisplay(HDZERO_PLACE),
  createDisplay({ ...HDZERO_PLACE, visible: { x: 10, y: 1, columns: 30, rows: 16 } }),
]

const WTFOS = [
  createDisplay({ columns: 30, rows: 15, left: 240, top: 0, cellWidth: 48, cellHeight: 72 }),
  WTFOS_50,
  WTFOS_50,
  WTFOS_60,
]

interface Goggles {
  id: string
  label: string
  /** One grid for every value of OSDn_TXT_RES, or a grid for each value. */
  display: Display | Display[]
}

const GOGGLES = [
  { id: 'dji', label: 'DJI O3 / O4', display: HD_53 },
  { id: 'dji-uhd', label: 'DJI O3 / O4, UHD font', display: HD_60 },
  { id: 'walksnail', label: 'Walksnail Avatar', display: HD_53 },
  { id: 'hdzero', label: 'HDZero', display: HDZERO },
  { id: 'wtfos', label: 'DJI FPV with wtfos', display: WTFOS },
  { id: 'any', label: 'By OSDn_TXT_RES', display: [SD, HD_50, HD_60, HD_53] },
] satisfies Goggles[]

const ANALOG_GOGGLES = [
  { id: 'pal', label: 'Analog, PAL' },
  { id: 'ntsc', label: 'Analog, NTSC' },
] satisfies { id: VideoSystem; label: string }[]

const ALL_GOGGLES = [...GOGGLES, ...ANALOG_GOGGLES]

export const isAnalog = (id: string): id is VideoSystem => id === 'pal' || id === 'ntsc'

export const resolutionOf = (params: Params, screen: number) =>
  param(params, `OSD${screen}_TXT_RES`)

/** From the registers of the MAX7456, where the middle of the range is no shift. */
const analogShift = (params: Params) => ({
  x: clamp(param(params, 'OSD_H_OFFSET'), 0, 63) - 32,
  y: clamp(param(params, 'OSD_V_OFFSET'), 0, 31) - 16,
})

/** Returns null when the goggles do not support OSDn_TXT_RES of the screen. */
export function displayOf(
  id: string,
  params: Params,
  screen: number,
  camera: CameraId,
): Display | null {
  if (isAnalog(id)) {
    return createAnalogDisplay(id, camera, analogShift(params))
  }

  const goggles: Goggles = GOGGLES.find((item) => item.id === id) ?? GOGGLES[0]
  const { display } = goggles

  return Array.isArray(display) ? (display[resolutionOf(params, screen)] ?? null) : display
}

/** What OSDn_TXT_RES means for ArduPilot itself. */
export const RESOLUTIONS: Grid[] = [
  { columns: 30, rows: 16 },
  { columns: 50, rows: 18 },
  { columns: 60, rows: 22 },
  { columns: 53, rows: 20 },
]

const SYMBOL_OPTIONS = { betaflight: 1 << 2, inav: 1 << 3 }

/** ArduPilot can send the symbols of another firmware, which needs its font in the goggles. */
export function symbolSet(params: Params): Firmware {
  const options = param(params, 'MSP_OPTIONS')

  if (options & SYMBOL_OPTIONS.inav) {
    return 'inav'
  }

  return options & SYMBOL_OPTIONS.betaflight ? 'betaflight' : 'ardupilot'
}

/** Makes ArduPilot send the symbols for the font of a firmware. */
export function changeSymbols(params: Params, firmware: Firmware): Changes {
  const others = param(params, 'MSP_OPTIONS') & ~(SYMBOL_OPTIONS.betaflight | SYMBOL_OPTIONS.inav)
  const added = firmware === 'ardupilot' ? 0 : SYMBOL_OPTIONS[firmware]

  return [['MSP_OPTIONS', others | added]]
}

/** Values of OSD_TYPE. */
export const OUTPUT = { analog: 1, displayPort: 5 }

export const hasOutput = (params: Params, output: number) =>
  ['OSD_TYPE', 'OSD_TYPE2'].some((name) => param(params, name) === output)

const isAnalogLayout = (params: Params) => hasOutput(params, OUTPUT.analog)

/** The parameters tell only the kind of the video, so the user chooses the goggles here. */
export const GOGGLES_OPTIONS: GogglesOptions = {
  options: ALL_GOGGLES,
  settings: ['OSD_TYPE', 'MSP_OPTIONS', 'OSD_H_OFFSET', 'OSD_V_OFFSET'],
  hiddenForNew: ['dji-uhd', 'any'],
  isAnalog,
  isAnalogLayout,
  chosen: () => null,
  summary: (params) => (isAnalogLayout(params) ? 'Analog' : 'HD'),
  choose: () => [],
}
