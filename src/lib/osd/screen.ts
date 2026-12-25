import type { Telemetry } from './telemetry'

export const COLUMNS = 53
export const ROWS = 20
export const CENTER_X = 26
export const CENTER_Y = 9

/** Font pages that Betaflight switches between to color its messages. */
export const SEVERITY = { normal: 0, info: 1, warning: 2, critical: 3 }

/**
 * A negative x aligns the text to the right edge.
 * {NAME} inserts the glyph of SYM_NAME and {NAME+2} the second one after it.
 */
export type Element = [x: number, y: number, text: string, page?: number]

export interface Screen {
  id: string
  label: string
  hasHorizon?: boolean
  hasLogo?: boolean
  elements: (telemetry: Telemetry, pages: number) => Element[]
}

export interface Profile {
  horizon: { horizontal: string; vertical?: string; halfWidth: number }
  /** Digits that carry the decimal point, starting at zero. */
  packedDigits?: { trailingDot: string; leadingDot: string }
  screens: Screen[]
}

/** Places one text per row. */
export const list = (x: number, y: number, rows: string[]): Element[] =>
  rows.map((text, i) => [x, y + i, text])

/** Splits a large image into the glyphs it is made of. */
export const picture = (
  x: number,
  y: number,
  symbol: string,
  width: number,
  height: number,
): Element[] =>
  list(
    x,
    y,
    Array.from({ length: height }, (_, row) =>
      Array.from({ length: width }, (_, column) => `{${symbol}+${row * width + column}}`).join(''),
    ),
  )

const SECTORS = ['N', '.', '|', '.', 'E', '.', '|', '.', 'S', '.', '|', '.', 'W', '.', '|', '.']
const SECTOR_SYMBOLS: Record<string, string> = { '.': 'LINE', '|': 'DIVIDED_LINE' }

export function compass({ heading }: Telemetry): Element {
  const center = Math.round(heading / 22.5)

  const text = Array.from({ length: 9 }, (_, i) => {
    const sector = SECTORS[(center + i - 4 + SECTORS.length) % SECTORS.length]

    return `{HEADING_${SECTOR_SYMBOLS[sector] ?? sector}}`
  })

  return [CENTER_X - 4, 1, text.join('')]
}

const CHARACTER_ROWS = [
  '!"#$%&\'()*+,-./',
  '0123456789:;<=>?',
  '@ABCDEFGHIJKLMNO',
  'PQRSTUVWXYZ[\\]^_',
]

export const characterSet = (x: number, y: number, page = 0): Element[] =>
  CHARACTER_ROWS.map((text, i) => [x, y + i, text, page])

export const SAMPLE_TEXT = ['THE QUICK BROWN FOX', 'JUMPS OVER THE LAZY DOG']
