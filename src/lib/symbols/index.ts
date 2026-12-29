import { GLYPHS_PER_PAGE, type OsdFont } from '../font/types'

import firmwareSymbols from './firmwareSymbols.json'
import { LABELS } from './labels'

export type Firmware = keyof typeof firmwareSymbols

export interface GlyphSymbol {
  /** Name of the constant in the firmware source. Later glyphs of a range get an offset. */
  constant: string
  label: string
}

export const FIRMWARES: { id: Firmware; label: string }[] = [
  { id: 'betaflight', label: 'Betaflight' },
  { id: 'inav', label: 'INAV' },
  { id: 'ardupilot', label: 'ArduPilot' },
]

export const firmwareLabel = (firmware: Firmware) =>
  FIRMWARES.find(({ id }) => id === firmware)!.label

function humanize(name: string) {
  const words = name
    .replace(/^SYM_/, '')
    .replace(/_START$/, '')
    .replaceAll('_', ' ')
    .toLowerCase()

  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The first of 16 direction arrows and its angle, clockwise from up in 22.5 degree steps. */
const ARROWS: Record<Firmware, { first: string; step: (offset: number) => number }> = {
  betaflight: { first: 'SYM_ARROW_SOUTH', step: (offset) => (24 - offset) % 16 },
  inav: { first: 'SYM_ARROW_UP', step: (offset) => offset },
  ardupilot: { first: 'SYM_ARROW_START', step: (offset) => offset },
}

const ARROW_NAMES = ['up', 'right', 'down', 'left']

/** Clockwise angle in degrees of a direction arrow, or null for other glyphs. */
export function arrowAngle(firmware: Firmware, code: number): number | null {
  const { first, step } = ARROWS[firmware]
  const offset = code - symbolByName(firmware, first)

  return offset >= 0 && offset < 16 ? step(offset) * 22.5 : null
}

function findSymbol(firmware: Firmware, name: string) {
  const symbol = firmwareSymbols[firmware].find((candidate) => candidate.name === name)

  if (!symbol) {
    throw new Error(`${name} does not exist in ${firmware}.`)
  }

  return symbol
}

export const symbolByName = (firmware: Firmware, name: string) => findSymbol(firmware, name).code

/** All glyphs of a symbol that has several. */
export function symbolCodes(firmware: Firmware, name: string) {
  const { code, count } = findSymbol(firmware, name)

  return Array.from({ length: count }, (_, i) => code + i)
}

function toMap(firmware: Firmware) {
  const map = new Map<number, GlyphSymbol[]>()

  for (const { name, code, count } of firmwareSymbols[firmware]) {
    const known = LABELS[name] ?? humanize(name)

    for (let i = 0; i < count; i++) {
      const angle = arrowAngle(firmware, code + i)
      const ownLabel = Array.isArray(known) ? known[i] : known
      const label = angle === null ? ownLabel : `Arrow ${ARROW_NAMES[angle / 90] ?? `${angle}°`}`
      const constant = i > 0 ? `${name} + ${i}` : name

      map.set(code + i, [...(map.get(code + i) ?? []), { constant, label }])
    }
  }

  return map
}

const SYMBOLS: Record<Firmware, Map<number, GlyphSymbol[]>> = {
  betaflight: toMap('betaflight'),
  inav: toMap('inav'),
  ardupilot: toMap('ardupilot'),
}

const BETAFLIGHT_PAGES = ['Normal', 'Info', 'Warning', 'Critical']

/** INAV addresses 512 distinct glyphs. Elsewhere extra pages repeat the first one in other colors. */
export const symbolCode = (firmware: Firmware, index: number) =>
  firmware === 'inav' ? index : index % GLYPHS_PER_PAGE

export interface GlyphSet {
  kind: 'arrow' | 'battery'
  /** Degrees clockwise from up for arrows, 0 to 6 for batteries. */
  glyphs: { index: number; value: number }[]
}

/** Finds the glyphs that show one icon in different states, such as an arrow that turns. */
export function glyphSet(firmware: Firmware, index: number): GlyphSet | null {
  const arrows = ARROWS[firmware]

  const sets: { kind: GlyphSet['kind']; first: string; values: number[] }[] = [
    {
      kind: 'arrow',
      first: arrows.first,
      values: Array.from({ length: 16 }, (_, i) => arrows.step(i) * 22.5),
    },
    { kind: 'battery', first: 'SYM_BATT_FULL', values: [6, 5, 4, 3, 2, 1, 0] },
  ]

  if (firmware === 'inav') {
    const values = Array.from({ length: 8 }, (_, i) => i * 45)

    sets.push({ kind: 'arrow', first: 'SYM_DECORATION', values })
  }

  for (const { kind, first, values } of sets) {
    const position = symbolCode(firmware, index) - symbolByName(firmware, first)

    if (position < 0 || position >= values.length) {
      continue
    }

    const start = index - position

    return { kind, glyphs: values.map((value, offset) => ({ index: start + offset, value })) }
  }

  return null
}

export const formatHex = (code: number) => code.toString(16).toUpperCase().padStart(2, '0')

export const glyphSymbols = (firmware: Firmware, index: number): GlyphSymbol[] =>
  SYMBOLS[firmware].get(symbolCode(firmware, index)) ?? []

// INAV fonts have { | } in their ASCII places, and ArduPilot draws the compass with them.
const INAV_BRACKETS = [0x7b, 0x7c, 0x7d]

/** The ASCII character a glyph stands for, or null when the firmware draws an icon there. */
export function glyphCharacter(firmware: Firmware, index: number): string | null {
  const code = symbolCode(firmware, index)

  if (firmware === 'inav' && INAV_BRACKETS.includes(index)) {
    return String.fromCharCode(index)
  }

  if (code <= 0x20 || code >= 0x60) {
    return null
  }

  const character = String.fromCharCode(code)
  const isIcon = glyphSymbols(firmware, index).length > 0 && !/[0-9A-Z]/.test(character)

  return isIcon ? null : character
}

export function symbolName(firmware: Firmware, index: number): string | null {
  if (symbolCode(firmware, index) === 0x20) {
    return 'Space'
  }

  const labels = new Set(glyphSymbols(firmware, index).map((symbol) => symbol.label))
  const character = glyphCharacter(firmware, index)
  const names = character ? [`Character ${character}`, ...labels] : [...labels]

  return names.join(' / ') || null
}

export function glyphTitle(firmware: Firmware, index: number): string {
  return symbolName(firmware, index) ?? `Not used by ${firmwareLabel(firmware)}`
}

/** Betaflight fonts with four pages use the extra ones for message colors. */
export const hasColorPages = (firmware: Firmware, pages: number) =>
  firmware === 'betaflight' && pages === BETAFLIGHT_PAGES.length

export function pageLabel(firmware: Firmware, page: number, pages: number): string {
  return hasColorPages(firmware, pages) ? BETAFLIGHT_PAGES[page] : `Page ${page + 1}`
}

export function firmwareInName(name: string): Firmware | null {
  if (/inav/i.test(name)) {
    return 'inav'
  }

  if (/ardu|apc|(^|[^a-z])ap([^a-z]|$)/i.test(name)) {
    return 'ardupilot'
  }

  if (/btfl|betaflight|bf/i.test(name)) {
    return 'betaflight'
  }

  return null
}

export function guessFirmware(name: string, font: OsdFont): Firmware {
  const known = firmwareInName(name)

  if (known) {
    return known
  }

  const isTwoPageAvatar = font.format !== 'hdzero' && font.glyphs.length === 2 * GLYPHS_PER_PAGE

  return isTwoPageAvatar ? 'inav' : 'betaflight'
}
