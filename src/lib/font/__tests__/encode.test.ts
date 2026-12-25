import { describe, expect, it } from 'vitest'

import { resizeFont, resizeGlyph, toHdzero } from '../convert'
import { encodeAvatar, encodeHdzero } from '../encode'
import { parseFont } from '../parse'
import { FHD_TILE, HD_TILE, type OsdFont, type TileSize } from '../types'

function createFont(tile: TileSize, pages: number): OsdFont {
  const glyphs = Array.from({ length: pages * 256 }, (_, index) => {
    const pixels = new Uint8ClampedArray(tile.width * tile.height * 4)

    for (let i = 0; i < pixels.length; i += 4) {
      pixels.set([index & 0xff, index >> 8, i & 0xff, i % 8 === 0 ? 255 : 90], i)
    }

    return pixels
  })

  return { format: 'avatar', tile, glyphs }
}

describe('font encoding', () => {
  it.each([
    [HD_TILE, 1],
    [HD_TILE, 4],
    [FHD_TILE, 2],
  ])('writes an Avatar PNG with %o tiles and %i pages without loss', (tile, pages) => {
    const font = createFont(tile, pages)

    expect(parseFont(encodeAvatar(font))).toEqual(font)
  })

  it.each([HD_TILE, FHD_TILE])('writes an HDZero BMP with %o tiles', (tile) => {
    const font = createFont(tile, 4)

    font.glyphs[5].fill(127, 0, 3)
    const decoded = parseFont(encodeHdzero(font))

    expect(decoded).toEqual(toHdzero(font))
    expect(decoded.glyphs).toHaveLength(512)
    expect([...decoded.glyphs[5].subarray(0, 8)]).toEqual([126, 126, 126, 255, 0, 0, 0, 0])
  })
})

describe('glyph resizing', () => {
  it('ignores the color of transparent pixels', () => {
    const pixels = new Uint8ClampedArray(HD_TILE.width * HD_TILE.height * 4)

    for (let i = 0; i < pixels.length; i += 4) {
      pixels.set(i % 8 ? [255, 0, 0, 0] : [10, 20, 30, 255], i)
    }

    const resized = resizeGlyph(pixels, HD_TILE, { width: 12, height: 18 })

    expect([...resized.subarray(0, 4)]).toEqual([10, 20, 30, 128])
  })

  it('keeps the font as is when the size already matches', () => {
    const font = createFont(HD_TILE, 1)

    expect(resizeFont(font, HD_TILE)).toBe(font)
  })
})
