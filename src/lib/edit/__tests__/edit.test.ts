import { describe, expect, it, vi } from 'vitest'

import { HD_TILE, type OsdFont } from '../../font/types'
import { FIRMWARES, glyphSymbols, symbolByName, symbolName, type Firmware } from '../../symbols'
import { matchGlyphs, type GlyphGroup } from '../copy'
import type { TextDesign } from '../design'
import { historyReducer } from '../history'
import { ICON_PACKS, loadIconPack } from '../iconPacks'
import { drawArtwork, symbolArt } from '../template'
import { DEFAULT_TEXT_STYLE, textGlyphs } from '../text'
import { findTextIcons } from '../textIcons'
import { searchCatalog, toCatalog } from '../typefaceCatalog'
import { DEFAULT_TYPEFACE } from '../typefaces'

function createFont(pages: number, fill = 255): OsdFont {
  const glyphs = Array.from({ length: pages * 256 }, () =>
    new Uint8ClampedArray(HD_TILE.width * HD_TILE.height * 4).fill(fill),
  )

  return { format: 'avatar', tile: HD_TILE, glyphs }
}

describe('historyReducer', () => {
  it('undoes and redoes edits, and drops the redo branch after a new edit', () => {
    const font = createFont(1)

    const change = (index: number) =>
      ({ type: 'apply', changes: new Map([[index, new Uint8ClampedArray(4)]]) }) as const

    const edited = historyReducer({ past: [], present: font, future: [] }, change(3))

    expect(edited.present.glyphs[3]).toHaveLength(4)

    const undone = historyReducer(edited, { type: 'undo' })

    expect(undone.present).toBe(font)
    expect(historyReducer(undone, { type: 'redo' }).present).toBe(edited.present)
    expect(historyReducer(undone, change(4)).future).toEqual([])
  })

  it('keeps the settings of the last drawing and undoes them with it', () => {
    const text: TextDesign = { typeface: DEFAULT_TYPEFACE, style: DEFAULT_TEXT_STYLE, groups: [] }
    const changes = new Map([[3, new Uint8ClampedArray(4)]])
    const start = { past: [], present: createFont(1), future: [] }
    const redrawn = historyReducer(start, { type: 'apply', changes, design: { text } })
    const edited = historyReducer(redrawn, { type: 'apply', changes })

    expect(edited.present.design?.text).toBe(text)
    const undone = historyReducer(historyReducer(edited, { type: 'undo' }), { type: 'undo' })

    expect(undone.present.design).toBeUndefined()
  })
})

describe('textGlyphs', () => {
  const find = (firmware: Firmware, pages: number, index: number) =>
    textGlyphs(firmware, createFont(pages)).find((glyph) => glyph.index === index)

  it('covers characters but not the icons that replace them', () => {
    expect(find('betaflight', 1, 0x41)?.character).toBe('A')
    expect(find('betaflight', 1, 0x24)).toBeUndefined()
    expect(find('inav', 2, 0x22)).toBeUndefined()
    expect(find('ardupilot', 1, 0x25)?.character).toBe('%')
  })

  it('knows the digits that carry a decimal point', () => {
    const trailing = symbolByName('inav', 'SYM_ZERO_HALF_TRAILING_DOT')
    const leading = symbolByName('ardupilot', 'SYM_DIG_OFS_2')

    expect(find('inav', 2, trailing + 7)).toMatchObject({ character: '7', dot: 'after' })
    expect(find('ardupilot', 1, leading)).toMatchObject({ character: '0', dot: 'before' })
  })

  it('skips extra pages without letters', () => {
    const font = createFont(4)

    font.glyphs[2 * 256 + 0x41].fill(0)
    const pages = new Set(textGlyphs('betaflight', font).map(({ index }) => index >> 8))

    expect([...pages]).toEqual([0, 1, 3])
  })
})

describe('findTextIcons', () => {
  const WHITE = [255, 255, 255, 255]
  const CYAN = [0, 200, 255, 255]

  function find(symbol: string, rectangles: [number[], number, number, number, number][]) {
    const font = createFont(1, 0)
    const index = symbolByName('ardupilot', symbol)

    for (const [color, left, top, width, height] of rectangles) {
      for (let y = top; y < top + height; y++) {
        for (let x = left; x < left + width; x++) {
          font.glyphs[index].set(color, (y * HD_TILE.width + x) * 4)
        }
      }
    }

    return findTextIcons('ardupilot', font).find((icon) => icon.index === index)
  }

  it('takes an icon of one color as text and keeps its color', () => {
    expect(find('SYM_ASPD', [[CYAN, 3, 10, 18, 14]])).toMatchObject({ color: [0, 200, 255] })
    expect(find('SYM_ASPD', [[WHITE, 3, 10, 18, 14]])).toMatchObject({ color: null })

    expect(
      find('SYM_RPM', [
        [WHITE, 3, 2, 18, 10],
        [CYAN, 3, 18, 18, 7],
      ]),
    ).toBeUndefined()
  })

  it('finds a caption that overlaps the picture', () => {
    const globe: [number[], number, number, number, number] = [CYAN, 2, 2, 20, 30]
    const letters = [3, 10, 17].map((x): typeof globe => [WHITE, x, 25, 4, 7])

    expect(find('SYM_GPS_LAT', [globe, ...letters])?.caption).toEqual({
      text: 'LAT',
      x: 12,
      top: 25,
      baseline: 32,
      capHeight: 7,
    })
  })

  it('finds a caption whose letters touch each other', () => {
    const icon = find('SYM_ALT_FT', [
      [CYAN, 4, 4, 16, 10],
      [WHITE, 8, 19, 2, 12],
      [WHITE, 7, 23, 9, 2],
      [WHITE, 12, 21, 2, 10],
    ])

    expect(icon?.caption?.text).toBe('ft')
  })

  it('leaves the letter W to the characters when it is also the watt symbol', () => {
    const font = createFont(1, 255)
    const icons = findTextIcons('betaflight', font).map(({ index }) => index)

    expect(icons).toContain(symbolByName('betaflight', 'SYM_VOLT'))
    expect(icons).not.toContain('W'.charCodeAt(0))
  })

  it('finds a compass letter above its tick', () => {
    const icon = find('SYM_HEADING_N', [
      [WHITE, 5, 4, 14, 12],
      [WHITE, 11, 20, 2, 8],
    ])

    expect(icon?.caption).toEqual({
      text: 'N',
      x: 12,
      top: 4,
      end: 20,
      baseline: 16,
      capHeight: 12,
    })
  })

  it('leaves pictures without a caption alone', () => {
    const bars = [3, 10, 17].map((x, i): [number[], number, number, number, number] => [
      WHITE,
      x,
      28 - i * 3,
      4,
      4 + i * 3,
    ])

    expect(find('SYM_RSSI', bars)).toBeUndefined()
    expect(find('SYM_TERALT', [[CYAN, 2, 24, 20, 8]])).toBeUndefined()

    const globe: [number[], number, number, number, number][] = [
      [CYAN, 2, 20, 20, 2],
      [CYAN, 3, 22, 3, 3],
      [CYAN, 11, 22, 2, 6],
      [CYAN, 18, 22, 3, 3],
      [CYAN, 5, 25, 14, 2],
      [CYAN, 8, 27, 2, 1],
      [CYAN, 14, 27, 2, 1],
    ]

    expect(find('SYM_GPS_LAT', globe)).toBeUndefined()

    const arrow: [number[], number, number, number, number][] = [
      [WHITE, 4, 21, 2, 5],
      [WHITE, 2, 22, 20, 2],
      [WHITE, 18, 21, 2, 5],
    ]

    expect(find('SYM_GPS_LAT', [[CYAN, 2, 10, 20, 20], ...arrow])).toBeUndefined()
  })
})

describe('matchGlyphs', () => {
  const match = (target: [Firmware, number], source: [Firmware, number], group: GlyphGroup) =>
    new Map(
      matchGlyphs(
        { firmware: target[0], font: createFont(target[1]) },
        { firmware: source[0], font: createFont(source[1]) },
        new Set([group]),
      ),
    )

  it('uses the same codes within one firmware', () => {
    const pairs = match(['betaflight', 4], ['betaflight', 1], 'text')

    expect(pairs.get(0x41)).toBe(0x41)
    expect(Math.max(...pairs.keys())).toBeLessThan(256)
  })

  it('pairs symbols of different firmwares by meaning', () => {
    const units = match(['inav', 2], ['betaflight', 1], 'units')

    expect(units.get(symbolByName('inav', 'SYM_KMH'))).toBe(symbolByName('betaflight', 'SYM_KPH'))
    const arrows = match(['betaflight', 1], ['inav', 2], 'arrows')

    expect(arrows.get(symbolByName('betaflight', 'SYM_ARROW_EAST'))).toBe(
      symbolByName('inav', 'SYM_ARROW_RIGHT'),
    )
  })
})

describe.each(FIRMWARES)('$label template', ({ id }) => {
  it('draws every symbol with icons that exist', async () => {
    vi.stubGlobal(
      'Path2D',
      class {
        addPath() {}
        moveTo() {}
        lineTo() {}
        ellipse() {}
        roundRect() {}
      },
    )

    const results: Record<string, unknown> = {
      getTransform: { a: 1, b: 0 },
      createLinearGradient: { addColorStop() {} },
      measureText: {
        actualBoundingBoxAscent: 70,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 9,
      },
    }

    const context = new Proxy({} as Record<string, unknown>, {
      get: (target, key: string) => target[key] ?? (() => results[key]),
    }) as unknown as CanvasRenderingContext2D

    const packs = await Promise.all(ICON_PACKS.map((pack) => loadIconPack(pack.id)))

    const missing = Array.from({ length: 512 }, (_, index) => index)
      .filter((index) => glyphSymbols(id, index).length > 0)
      .filter((index) => !textGlyphs(id, createFont(2)).some((glyph) => glyph.index === index))
      .filter((index) => {
        const art = symbolArt(id, index)
        const text = { family: 'Test' }

        for (const icons of packs) {
          if (art) {
            drawArtwork(art, { context, text, color: '#fff', icons, isColorful: true })
          }
        }

        return !art
      })

    expect(missing.map((index) => symbolName(id, index))).toEqual([])
    vi.unstubAllGlobals()
  })

  it('has every part of the crosshair', () => {
    const art = Array.from({ length: 512 }, (_, index) => symbolArt(id, index))
    const parts = art.flatMap((part) => (part?.part === 'crosshair' ? [part.column] : []))

    expect([...new Set(parts)].sort()).toEqual([0, 1, 2])
  })
})

describe('typeface catalog', () => {
  const font = (id: string, family: string, patch = {}) => ({
    id,
    family,
    subsets: ['latin'],
    weights: [400],
    styles: ['normal'],
    category: 'sans-serif',
    ...patch,
  })

  const catalog = toCatalog([
    font('abel', 'Abel'),
    font('exo-2', 'Exo 2', { weights: [300, 500, 700, 900] }),
    font('material-icons', 'Material Icons', { category: 'icons' }),
    font('noto-kufi', 'Noto Kufi', { subsets: ['arabic'] }),
    font('fira-mono', 'Fira Mono', { category: 'monospace' }),
    font('mono-fira', 'Mono Fira'),
  ])

  it('keeps typefaces with letters and puts the suggested ones first', () => {
    expect(catalog.map(({ id }) => id)).toEqual(['exo-2', 'abel', 'fira-mono', 'mono-fira'])
    expect(catalog[0].source).toMatch(/exo-2@latest\/latin-500-normal\.woff2$/)
  })

  it('searches names and categories', () => {
    const search = (query: string) => searchCatalog(catalog, query).map(({ id }) => id)

    expect(search(' MONO ')).toEqual(['mono-fira', 'fira-mono'])
    expect(search('fira monospace')).toEqual(['fira-mono'])
    expect(search('nothing')).toEqual([])
  })
})
