import { describe, expect, it } from 'vitest'

import { FIRMWARES, symbolName } from '../../symbols'
import firmwareSymbols from '../../symbols/firmwareSymbols.json'
import { COLUMNS, osdScreens, renderScreen, ROWS } from '../index'

const FRAMES = Array.from({ length: 240 }, (_, i) => i / 4)

describe.each(FIRMWARES)('$label screens', ({ id }) => {
  const cells = osdScreens(id).flatMap((screen) =>
    FRAMES.flatMap((time) => renderScreen(id, screen, 1, time)),
  )

  it('stay inside the grid', () => {
    const outside = cells.filter(({ x, y }) => x < 0 || x >= COLUMNS || y < 0 || y >= ROWS)

    expect(outside).toEqual([])
  })

  it('show every firmware symbol and character', () => {
    const shown = new Set(cells.map(({ index }) => index))

    const symbols = firmwareSymbols[id].flatMap(({ code, count }) =>
      Array.from({ length: count }, (_, i) => code + i),
    )

    const characters = Array.from({ length: 0x40 }, (_, i) => 0x20 + i)
    const missing = [...symbols, ...characters].filter((code) => !shown.has(code))

    expect(missing.map((code) => symbolName(id, code))).toEqual([])
  })
})

it('uses color pages only when the font has them', () => {
  const [flight] = osdScreens('betaflight')

  const maxIndex = (pages: number) =>
    Math.max(
      ...FRAMES.flatMap((time) => renderScreen('betaflight', flight, pages, time)).map(
        ({ index }) => index,
      ),
    )

  expect(maxIndex(1)).toBeLessThan(256)
  expect(maxIndex(4)).toBeGreaterThan(3 * 256)
})
