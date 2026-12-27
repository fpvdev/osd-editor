import { GLYPHS_PER_PAGE } from '../font/types'
import type { DrawnElement } from '../osd/display'

import type { ElementId } from './elements'
import firmware from './firmware.json'
import type { Settings } from './settings'

const MISSING = '?'.charCodeAt(0)

/** INAV replaces its symbols with those of Betaflight for the fonts that DJI goggles have. */
export function translateSymbols(
  drawn: DrawnElement<ElementId>[],
  { symbols, hasMissingMarks }: Settings,
): DrawnElement<ElementId>[] {
  if (symbols !== 'betaflight') {
    return drawn
  }

  const translate = (glyph: number) => {
    const code = firmware.betaflightSymbols[glyph]
    const isMissing = code === MISSING && glyph !== MISSING

    return isMissing && !hasMissingMarks ? ' ' : String.fromCharCode(code)
  }

  return drawn.map(({ id, writes }) => ({
    id,
    writes: writes.map(({ page, text, ...place }) => ({
      ...place,
      page: 0,
      text: Array.from(text, (character) =>
        translate(page * GLYPHS_PER_PAGE + character.charCodeAt(0)),
      ).join(''),
    })),
  }))
}
