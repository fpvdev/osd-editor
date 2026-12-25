import type { Firmware } from '../symbols'

import { param, type Params } from './params'

export interface Grid {
  columns: number
  rows: number
}

export interface Area extends Grid {
  x: number
  y: number
}

/** The picture all sizes below refer to. */
export const PICTURE = { width: 1920, height: 1080 }

/** Widths of the camera image on the picture. */
export const CAMERAS = [
  { id: 'wide', label: '16:9', width: 1920 },
  { id: 'standard', label: '4:3', width: 1440 },
] as const

export type CameraId = (typeof CAMERAS)[number]['id']

/** How goggles place characters on the picture. */
export interface Display extends Grid {
  left: number
  top: number
  cellWidth: number
  cellHeight: number
  /** The coordinates of the flight controller that are visible. */
  visible: Area
  /** Texts start further to the right than told, but keep the distance between characters. */
  isStretched?: boolean
}

type DisplayOptions = Pick<Display, 'columns' | 'rows'> & Partial<Display>

const createDisplay = (options: DisplayOptions): Display => {
  const { columns, rows, cellWidth = 36, cellHeight = 54 } = options

  return {
    cellWidth,
    cellHeight,
    left: (PICTURE.width - columns * cellWidth) / 2,
    top: (PICTURE.height - rows * cellHeight) / 2,
    visible: { x: 0, y: 0, columns, rows },
    ...options,
  }
}

const SMALL_CELL = { cellWidth: 32, cellHeight: 48 }

const SD = createDisplay({ columns: 30, rows: 16, cellWidth: 45, cellHeight: 67.5 })
const HD_50 = createDisplay({ columns: 50, rows: 18 })
const HD_53 = createDisplay({ columns: 53, rows: 20 })
const HD_60 = createDisplay({ columns: 60, rows: 22, ...SMALL_CELL })

/** From hdzero-vtx and hdzero-goggle. */
const HDZERO_PLACE = { columns: 50, rows: 18, left: 30, top: 60 }

const HDZERO = [
  createDisplay({
    ...HDZERO_PLACE,
    visible: { x: 0, y: 0, columns: 30, rows: 16 },
    isStretched: true,
  }),
  createDisplay(HDZERO_PLACE),
  createDisplay({ ...HDZERO_PLACE, visible: { x: 10, y: 1, columns: 30, rows: 16 } }),
]

/** From msp-osd, which draws on a picture of 1440 × 810. */
const WTFOS_HD = createDisplay({
  columns: 50,
  rows: 18,
  left: 160,
  top: 80 / 0.75,
  ...SMALL_CELL,
})

const WTFOS = [
  createDisplay({ columns: 30, rows: 15, left: 240, top: 0, cellWidth: 48, cellHeight: 72 }),
  WTFOS_HD,
  WTFOS_HD,
  createDisplay({ columns: 60, rows: 22, left: 0, top: 0, ...SMALL_CELL }),
]

interface Goggles {
  id: string
  label: string
  /** One grid for every value of OSDn_TXT_RES, or a grid for each value. */
  display: Display | Display[]
}

export const GOGGLES = [
  { id: 'dji', label: 'DJI O3 / O4', display: HD_53 },
  { id: 'dji-uhd', label: 'DJI O3 / O4, UHD font', display: HD_60 },
  { id: 'walksnail', label: 'Walksnail Avatar', display: HD_53 },
  { id: 'hdzero', label: 'HDZero', display: HDZERO },
  { id: 'wtfos', label: 'DJI FPV with wtfos', display: WTFOS },
  { id: 'any', label: 'By OSDn_TXT_RES', display: [SD, HD_50, HD_60, HD_53] },
] as const satisfies Goggles[]

export type GogglesId = (typeof GOGGLES)[number]['id']

export const resolutionOf = (params: Params, screen: number) =>
  param(params, `OSD${screen}_TXT_RES`)

/** Returns null when the goggles do not support OSDn_TXT_RES of the screen. */
export function displayOf(id: GogglesId, params: Params, screen: number): Display | null {
  const display: Goggles['display'] = GOGGLES.find((goggles) => goggles.id === id)!.display

  return Array.isArray(display) ? (display[resolutionOf(params, screen)] ?? null) : display
}

export const FALLBACK_DISPLAY = HD_50

/** What OSDn_TXT_RES means for ArduPilot itself. */
export const RESOLUTIONS: Grid[] = [
  { columns: 30, rows: 16 },
  { columns: 50, rows: 18 },
  { columns: 60, rows: 22 },
  { columns: 53, rows: 20 },
]

export const gridLabel = ({ columns, rows }: Grid) => `${columns} × ${rows}`

export const SYMBOL_OPTIONS = { betaflight: 1 << 2, inav: 1 << 3 }

/** ArduPilot can send the symbols of another firmware, which needs its font in the goggles. */
export function symbolSet(params: Params): Firmware {
  const options = param(params, 'MSP_OPTIONS')

  if (options & SYMBOL_OPTIONS.inav) {
    return 'inav'
  }

  return options & SYMBOL_OPTIONS.betaflight ? 'betaflight' : 'ardupilot'
}

const DISPLAYPORT = 5

export const isDisplayPort = (params: Params) =>
  ['OSD_TYPE', 'OSD_TYPE2'].some((name) => param(params, name) === DISPLAYPORT)
