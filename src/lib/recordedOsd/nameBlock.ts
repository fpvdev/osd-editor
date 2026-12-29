import type { Block } from './findBlocks'
import type { Glyphs } from './groupFrames'
import type { Meanings, SymbolRole } from './meanings'

export interface ElementName {
  /** Whether the label tells what it is. */
  isKnown: boolean
  label: string
  /** What the element shows at one of the moments. */
  text: string
}

/** So many moments tell whether a text changes. */
const SAMPLES = 200

/** What has no icon of its own, or shares it with others. */
const TEXT_LABELS: [pattern: RegExp, label: string][] = [
  [/^[\d.]+ ?MW$/, 'Transmitter power'],
  [/^[\d.]+ ?W$/, 'Power'],
  [/^[\d.]+ ?M?WH$/, 'Used energy'],
  [/^[\d.]+ ?\/$/, 'Efficiency'],
  [/^[\d.]+ ?V$/, 'Voltage'],
  [/^[\d.]+ ?A$/, 'Current'],
]

const TIME = /^\d+:\d\d$/
/** Some moments can be different, such as before the first value comes. */
const MOST = 0.8
/** Messages can also be short, such as a distance to a waypoint. */
const SOME = 0.2

const isWords = (text: string) => /[A-Z]{3}/i.test(text)

export const quote = (text: string) => `“${text}”`

/** Writes characters in a line. Icons are left out. */
export const readText = (glyphs: Iterable<number>, { characterOf }: Meanings) =>
  Array.from(glyphs, (glyph) => (glyph ? characterOf(glyph) : ' '))
    .join('')
    .replace(/ +/g, ' ')
    .trim()

function takeSamples<T>(items: T[]) {
  const step = Math.max(1, items.length / SAMPLES)

  return items.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step))
}

function labelOf(texts: string[], glyphs: number[], { meaningOf, isMode }: Meanings) {
  const areMostly = (test: (text: string) => boolean) =>
    texts.filter(test).length >= texts.length * MOST

  if (areMostly(isMode)) {
    return 'Flight mode'
  }

  const known = TEXT_LABELS.find(([pattern]) => areMostly((text) => pattern.test(text)))
  const symbols = glyphs.map((glyph) => meaningOf(glyph))

  const labelWith = (role: SymbolRole) => symbols.find((meaning) => meaning?.role === role)?.label
  const label = known?.[1] ?? labelWith('icon')

  if (label) {
    return label
  }

  if (texts.filter(isWords).length >= texts.length * SOME) {
    return new Set(texts).size > 1 ? 'Messages' : null
  }

  return labelWith('unit') ?? (areMostly((text) => TIME.test(text)) ? 'Time' : null)
}

/** Names a block by all that it shows. */
export function nameBlock(
  frames: Glyphs[],
  columns: number,
  { y, from, to }: Block,
  meanings: Meanings,
): ElementName {
  const isShown = (glyph: number) => glyph > 0 && meanings.meaningOf(glyph)?.role !== 'drawing'

  const moments = takeSamples(
    frames
      .map((frame) => frame.subarray(y * columns + from, y * columns + to + 1))
      .filter((glyphs) => glyphs.some(isShown)),
  ).map((glyphs) => Array.from(glyphs, (glyph) => (isShown(glyph) ? glyph : 0)))

  const texts = moments.map((glyphs) => readText(glyphs, meanings))
  const text = texts[Math.floor(texts.length / 2)]
  const label = labelOf(texts, [...new Set(moments.flat())], meanings)

  return { isKnown: label !== null, label: label ?? (text ? quote(text) : 'Symbols'), text }
}
