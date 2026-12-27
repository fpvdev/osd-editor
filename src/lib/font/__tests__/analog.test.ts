import { expect, test } from 'vitest'

import { parseAnalogFont } from '../analog'

const GLYPH_BYTES = 54
const GLYPHS = 256

test('reads the same glyphs from BIN and MCM files', () => {
  const bin = Uint8Array.from({ length: GLYPH_BYTES * GLYPHS }, (_, i) => (i * 7) % 256)

  const lines = Array.from({ length: GLYPHS }, (_, glyph) => [
    ...bin.subarray(glyph * GLYPH_BYTES, (glyph + 1) * GLYPH_BYTES),
    ...Array<number>(10).fill(0x55),
  ]).flat()

  const mcm = ['MAX7456', ...lines.map((byte) => byte.toString(2).padStart(8, '0')), ''].join(
    '\r\n',
  )
  const font = parseAnalogFont(bin)

  expect(font.glyphs).toHaveLength(GLYPHS)
  expect(parseAnalogFont(new TextEncoder().encode(mcm))).toEqual(font)
})

test('reads black, white and transparent pixels', () => {
  const bin = new Uint8Array(GLYPH_BYTES * GLYPHS)

  bin[0] = 0b00100111

  expect([...parseAnalogFont(bin).glyphs[0].subarray(0, 16)]).toEqual([
    ...[0, 0, 0, 255],
    ...[255, 255, 255, 255],
    ...[0, 0, 0, 0],
    ...[0, 0, 0, 0],
  ])
})

test('rejects other files', () => {
  expect(() => parseAnalogFont(new Uint8Array(100))).toThrow('not a font')
})
