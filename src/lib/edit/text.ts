import { GLYPHS_PER_PAGE, pageCount, type OsdFont } from '../font/types'
import type { Steps } from '../steps'
import { glyphCharacter, glyphSymbols, type Firmware } from '../symbols'

import type { GlyphChanges } from './history'
import { DEFAULT_EFFECT, renderTiles, UNIT_HEIGHT, UNIT_WIDTH, type Effect } from './render'

export type CharacterGroup = 'digits' | 'letters' | 'punctuation'
export type TextGroup = CharacterGroup | 'icons'

export const TEXT_GROUPS: { id: TextGroup; label: string }[] = [
  { id: 'digits', label: 'Digits' },
  { id: 'letters', label: 'Letters' },
  { id: 'punctuation', label: 'Punctuation' },
  { id: 'icons', label: 'Words in icons' },
]

export interface TextGlyph {
  index: number
  character: string
  group: CharacterGroup
  /** Digits of INAV and ArduPilot can share a decimal point with their neighbor. */
  dot?: 'before' | 'after'
}

export interface TextStyle {
  family: string
  capHeight: number
  stretch: number
  thickness: number
  offsetY: number
  effect: Effect
  /** One color per font page. */
  colors: string[]
}

export const PAGE_COLORS = ['#ffffff', '#33e04d', '#ffa826', '#ff2e2e']

export const DEFAULT_TEXT_STYLE: Omit<TextStyle, 'family'> = {
  capHeight: 17,
  stretch: 1,
  thickness: 0,
  offsetY: 0,
  effect: DEFAULT_EFFECT,
  colors: PAGE_COLORS,
}

const CHARACTER_SYMBOLS: Record<string, string> = {
  SYM_GPS_SECOND: '"',
  SYM_GPS_MINUTE: "'",
  SYM_HYPHEN: '-',
  SYM_PCNT: '%',
}

const DOTTED_DIGIT = /^SYM_(?:ZERO_HALF_(TRAILING|LEADING)_DOT|DIG_OFS_([12]))(?: \+ (\d))?$/

function groupOf(character: string): CharacterGroup {
  if (/\d/.test(character)) {
    return 'digits'
  }

  return /[A-Z]/i.test(character) ? 'letters' : 'punctuation'
}

export function textGlyph(firmware: Firmware, index: number): TextGlyph | null {
  const constants = glyphSymbols(firmware, index).map(({ constant }) => constant)

  for (const constant of constants) {
    const dotted = DOTTED_DIGIT.exec(constant)

    if (!dotted) {
      continue
    }

    const [, inavSide, ardupilotSide, digit = '0'] = dotted
    const isAfter = inavSide === 'TRAILING' || ardupilotSide === '1'

    return { index, character: digit, group: 'digits', dot: isAfter ? 'after' : 'before' }
  }

  const character =
    glyphCharacter(firmware, index) ??
    constants.map((constant) => CHARACTER_SYMBOLS[constant]).find(Boolean)

  return character ? { index, character, group: groupOf(character) } : null
}

export const isBlank = (pixels: Uint8ClampedArray) =>
  pixels.every((value, i) => i % 4 !== 3 || value === 0)

/** Lists the glyphs that hold text. By default extra pages count only if they have letters. */
export function textGlyphs(
  firmware: Firmware,
  font: OsdFont,
  { everyPage = false } = {},
): TextGlyph[] {
  const pages = Array.from({ length: pageCount(font) }, (_, page) => page).filter(
    (page) =>
      everyPage ||
      page === 0 ||
      firmware === 'inav' ||
      !isBlank(font.glyphs[page * GLYPHS_PER_PAGE + 'A'.charCodeAt(0)]),
  )

  return font.glyphs.flatMap((_, index) => {
    if (!pages.includes(Math.floor(index / GLYPHS_PER_PAGE))) {
      return []
    }

    return textGlyph(firmware, index) ?? []
  })
}

const capRatios = new Map<string, number>()

function capRatio(context: CanvasRenderingContext2D, family: string) {
  let ratio = capRatios.get(family)

  if (!ratio) {
    context.font = `100px "${family}"`
    ratio = context.measureText('H').actualBoundingBoxAscent / 100 || 0.7
    capRatios.set(family, ratio)
  }

  return ratio
}

export interface LabelStyle {
  family: string
  stretch?: number
  /** Extra stroke width of a letter as tall as `DEFAULT_TEXT_STYLE.capHeight`. */
  thickness?: number
}

interface LabelOptions extends LabelStyle {
  capHeight: number
  /** Center of the text. */
  x: number
  baseline: number
  maxWidth: number
}

/** Draws text centered by its visible shape and squeezes it when it is too wide. */
export function drawLabel(context: CanvasRenderingContext2D, text: string, options: LabelOptions) {
  const { family, capHeight, x, baseline, maxWidth, stretch = 1 } = options
  const thickness = ((options.thickness ?? 0) * capHeight) / DEFAULT_TEXT_STYLE.capHeight
  const size = capHeight / capRatio(context, family)

  context.font = `${size}px "${family}"`
  context.textAlign = 'left'
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = context.measureText(text)
  const width = left + right + thickness
  const scale = Math.min(stretch, maxWidth / width)

  context.save()
  context.translate(x, baseline)
  context.scale(scale, 1)
  const start = (left - right) / 2

  if (thickness > 0) {
    context.lineWidth = thickness
    context.lineJoin = 'round'
    context.strokeText(text, start, 0)
  }

  context.fillText(text, start, 0)
  context.restore()
}

export function drawTextGlyph(
  context: CanvasRenderingContext2D,
  { character, dot }: TextGlyph,
  style: TextStyle,
) {
  const { family, capHeight, stretch, thickness, offsetY, effect } = style
  const baseline = (UNIT_HEIGHT + capHeight) / 2 + offsetY
  const shared = { family, capHeight, baseline, stretch, thickness }
  const maxWidth = UNIT_WIDTH - 2 * effect.size

  drawLabel(context, character, { ...shared, x: UNIT_WIDTH / 2, maxWidth })

  if (dot) {
    drawLabel(context, '.', { ...shared, x: dot === 'after' ? UNIT_WIDTH : 0, maxWidth })
  }
}

export function* renderText(
  font: OsdFont,
  glyphs: TextGlyph[],
  style: TextStyle,
): Steps<GlyphChanges> {
  const images = yield* renderTiles(font.tile, glyphs.length, style.effect, (context, position) => {
    const glyph = glyphs[position]
    const color = style.colors[Math.floor(glyph.index / GLYPHS_PER_PAGE)] ?? style.colors[0]

    context.fillStyle = color
    context.strokeStyle = color
    drawTextGlyph(context, glyph, style)
  })

  return new Map(glyphs.map(({ index }, position) => [index, images[position]]))
}
