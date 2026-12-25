import { GLYPHS_PER_PAGE } from '../font/types'
import type { Firmware } from '../symbols'
import firmwareSymbols from '../symbols/firmwareSymbols.json'

import { ardupilot } from './ardupilot'
import { betaflight } from './betaflight'
import { inav } from './inav'
import { CENTER_X, CENTER_Y, COLUMNS, ROWS, type Profile, type Screen } from './screen'
import { simulate, type Telemetry } from './telemetry'

export { COLUMNS, ROWS } from './screen'

export interface Cell {
  x: number
  y: number
  /** Index into the glyphs of the font. */
  index: number
}

const PROFILES: Record<Firmware, Profile> = { betaflight, inav, ardupilot }

const TILE_RATIO = 2 / 3
const DEGREES_PER_ROW = 3
const HORIZONTAL_STEPS = 9
const VERTICAL_STEPS = 6
const HORIZON_HALF_HEIGHT = 4

const CODES = Object.fromEntries(
  Object.entries(firmwareSymbols).map(([firmware, symbols]) => [
    firmware,
    new Map(symbols.map(({ name, code }) => [name, code])),
  ]),
) as Record<Firmware, Map<string, number>>

function symbolByName(firmware: Firmware, name: string) {
  const code = CODES[firmware].get(`SYM_${name}`)

  if (code === undefined) {
    throw new Error(`SYM_${name} does not exist in ${firmware}.`)
  }

  return code
}

function toCodes(firmware: Firmware, text: string): number[] {
  const { packedDigits } = PROFILES[firmware]

  const packed = packedDigits
    ? text.replace(/(\d)\.(\d)/g, `{${packedDigits.trailingDot}+$1}{${packedDigits.leadingDot}+$2}`)
    : text

  return [...packed.matchAll(/\{(\w+)(?:\+(\d+))?\}|(.)/g)].map(([, name, offset, character]) =>
    name ? symbolByName(firmware, name) + Number(offset ?? 0) : character.charCodeAt(0),
  )
}

/** Rows between the crosshair and the horizon, positive when the horizon is above. */
const horizonRows = ({ pitch }: Telemetry) => -pitch / DEGREES_PER_ROW

function horizonCells(firmware: Firmware, telemetry: Telemetry): Cell[] {
  const { horizontal, vertical, halfWidth } = PROFILES[firmware].horizon
  const slope = TILE_RATIO * Math.tan(telemetry.roll)
  const offset = horizonRows(telemetry)
  const cells: Cell[] = []

  if (vertical && Math.abs(telemetry.roll) > Math.PI / 4) {
    const firstBar = symbolByName(firmware, vertical)

    for (let dy = -HORIZON_HALF_HEIGHT; dy <= HORIZON_HALF_HEIGHT; dy++) {
      const position = (dy - offset) / slope + 0.5
      const column = Math.floor(position)
      const step = Math.floor((position - column) * VERTICAL_STEPS)

      if (Math.abs(column) > halfWidth) {
        continue
      }

      cells.push({ x: CENTER_X + column, y: CENTER_Y - dy, index: firstBar + step })
    }

    return cells
  }

  const firstBar = symbolByName(firmware, horizontal)

  for (let dx = -halfWidth; dx <= halfWidth; dx++) {
    const position = slope * dx + offset + 0.5
    const row = Math.floor(position)
    const step = HORIZONTAL_STEPS - 1 - Math.floor((position - row) * HORIZONTAL_STEPS)

    if (Math.abs(row) > HORIZON_HALF_HEIGHT) {
      continue
    }

    cells.push({ x: CENTER_X + dx, y: CENTER_Y - row, index: firstBar + step })
  }

  return cells
}

export const osdScreens = (firmware: Firmware): Screen[] => PROFILES[firmware].screens

/** Lays out one frame of a screen with the symbols the firmware would send. */
export function renderScreen(
  firmware: Firmware,
  screen: Screen,
  pages: number,
  time: number,
): Cell[] {
  const telemetry = simulate(time)
  const cells = new Map<number, Cell>()
  const put = (cell: Cell) => cells.set(cell.y * COLUMNS + cell.x, cell)

  if (screen.hasHorizon) {
    horizonCells(firmware, telemetry).forEach(put)
  }

  for (const [x, y, text, page = 0] of screen.elements(telemetry, pages)) {
    const codes = toCodes(firmware, text)
    const start = x < 0 ? COLUMNS + x - codes.length : x
    const firstGlyph = page < pages ? page * GLYPHS_PER_PAGE : 0

    codes.forEach((code, i) => put({ x: start + i, y, index: firstGlyph + code }))
  }

  return [...cells.values()]
}

/** A sky and ground split that lines up with the artificial horizon. */
export function horizonBackground(time: number): string {
  const telemetry = simulate(time)
  const sin = Math.sin(telemetry.roll)
  const cos = Math.cos(telemetry.roll)
  const length = COLUMNS * TILE_RATIO * Math.abs(sin) + ROWS * cos
  const offset = CENTER_Y + 0.5 - ROWS / 2 - horizonRows(telemetry)
  const split = 50 + (offset * cos * 100) / length
  const angle = 180 - (telemetry.roll * 180) / Math.PI

  return `linear-gradient(${angle.toFixed(2)}deg, oklch(0.55 0.1 250), oklch(0.8 0.05 230) ${split.toFixed(2)}%, oklch(0.5 0.05 140) ${(split + 0.3).toFixed(2)}%, oklch(0.36 0.05 130))`
}
