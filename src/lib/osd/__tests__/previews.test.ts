import { describe, expect, it } from 'vitest'

import { FIRMWARES, symbolName } from '../../symbols'
import firmwareSymbols from '../../symbols/firmwareSymbols.json'
import { osdPreviews, type Preview } from '../previews'

const TIMES = Array.from({ length: 240 }, (_, i) => i / 4)

/** Every glyph that a preview draws during the sample flight. */
function drawnGlyphs({ scene }: Preview, fontPages: number) {
  const draw = scene.start(0, fontPages)

  return TIMES.flatMap((time) => [...draw(time, false).values()].map(({ glyph }) => glyph))
}

describe.each(FIRMWARES)('$label previews', ({ id }) => {
  it('show every firmware symbol and character', () => {
    const shown = new Set(osdPreviews(id).flatMap((preview) => drawnGlyphs(preview, 1)))

    const symbols = firmwareSymbols[id].flatMap(({ code, count }) =>
      Array.from({ length: count }, (_, i) => code + i),
    )

    const characters = Array.from({ length: 0x3f }, (_, i) => 0x21 + i)
    const missing = [...symbols, ...characters].filter((code) => code !== 0x20 && !shown.has(code))

    expect(missing.map((code) => symbolName(id, code))).toEqual([])
  })
})

it('uses color pages only when the font has them', () => {
  const [flight] = osdPreviews('betaflight')

  expect(Math.max(...drawnGlyphs(flight, 1))).toBeLessThan(256)
  expect(Math.max(...drawnGlyphs(flight, 4))).toBeGreaterThan(3 * 256)
})
