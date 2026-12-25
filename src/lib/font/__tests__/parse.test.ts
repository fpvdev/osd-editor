import { encode } from 'fast-png'
import { describe, expect, it } from 'vitest'

import { joinPages, parseFont } from '../parse'
import { FHD_TILE, HD_TILE, type TileSize } from '../types'

type Rgba = [number, number, number, number]

const colorOf = (index: number): Rgba => [index & 0xff, index >> 8, 200, 90]

function drawSheet(
  width: number,
  height: number,
  tile: TileSize,
  count: number,
  position: (index: number) => [number, number],
) {
  const data = new Uint8Array(width * height * 4)

  for (let index = 0; index < count; index++) {
    const [left, top] = position(index)

    for (let y = 0; y < tile.height; y++) {
      for (let x = 0; x < tile.width; x++) {
        data.set(colorOf(index), ((top + y) * width + left + x) * 4)
      }
    }
  }

  return data
}

function encodeBmp(width: number, height: number, rgba: Uint8Array) {
  const stride = Math.ceil((width * 3) / 4) * 4
  const bytes = new Uint8Array(54 + stride * height)
  const view = new DataView(bytes.buffer)

  bytes.set([0x42, 0x4d])
  view.setUint32(10, 54, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(28, 24, true)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = rgba.subarray((y * width + x) * 4)

      bytes.set([b, g, r], 54 + (height - 1 - y) * stride + x * 3)
    }
  }

  return bytes
}

const firstPixel = (glyph: Uint8ClampedArray) => [...glyph.subarray(0, 4)]
const lastPixel = (glyph: Uint8ClampedArray) => [...glyph.subarray(-4)]

describe('parseFont', () => {
  it.each([
    ['side by side', 4 * 24, 256 * 36, 1024, (i: number) => [(i >> 8) * 24, (i & 0xff) * 36]],
    ['stacked', 24, 512 * 36, 512, (i: number) => [0, i * 36]],
  ] as const)('reads Avatar PNG pages %s and keeps alpha', (_, width, height, count, position) => {
    const data = drawSheet(
      width,
      height,
      HD_TILE,
      count,
      (i) => [...position(i)] as [number, number],
    )

    const font = parseFont(encode({ width, height, data, channels: 4 }))

    expect(font).toMatchObject({ format: 'avatar', tile: HD_TILE })
    expect(font.glyphs).toHaveLength(count)

    for (const index of [0, 255, 256, count - 1]) {
      expect(firstPixel(font.glyphs[index])).toEqual(colorOf(index))
      expect(lastPixel(font.glyphs[index])).toEqual(colorOf(index))
    }
  })

  it.each([
    [HD_TILE, 0],
    [HD_TILE, 6],
    [FHD_TILE, 0],
  ])('reads HDZero BMP with %o tiles and a %i px gap', (tile, gap) => {
    const width = 16 * (tile.width + gap) + gap
    const height = 32 * (tile.height + gap) + gap

    const data = drawSheet(width, height, tile, 512, (i) => [
      gap + (i % 16) * (tile.width + gap),
      gap + (i >> 4) * (tile.height + gap),
    ])

    data.set([127, 127, 127, 255], (gap * width + gap) * 4)
    const font = parseFont(encodeBmp(width, height, data))

    expect(font).toMatchObject({ format: 'hdzero', tile })
    expect(firstPixel(font.glyphs[0])).toEqual([0, 0, 0, 0])

    for (const index of [17, 300, 511]) {
      const [r, g, b] = colorOf(index)

      expect(firstPixel(font.glyphs[index])).toEqual([r, g, b, 255])
      expect(lastPixel(font.glyphs[index])).toEqual([r, g, b, 255])
    }
  })

  it('joins bin page files', () => {
    const size = FHD_TILE.width * FHD_TILE.height * 4
    const page = (value: number) => parseFont(new Uint8Array(size * 256).fill(value))
    const font = joinPages([page(10), page(20)])

    expect(font.format).toBe('wtfos-bin')
    expect(font.glyphs).toHaveLength(512)
    expect(font.glyphs[256][0]).toBe(20)
  })

  it('rejects images with an unknown layout', () => {
    const png = encode({ width: 10, height: 10, data: new Uint8Array(400), channels: 4 })

    expect(() => parseFont(png)).toThrow('10×10')
  })
})
