import { expect, it } from 'vitest'
import { packFont, unpackFont } from './recent'
import { FHD_TILE, type OsdFont } from './types'

it('restores a stored font', async () => {
  const size = FHD_TILE.width * FHD_TILE.height * 4
  const glyphs = Array.from({ length: 512 }, (_, i) => new Uint8ClampedArray(size).fill(i % 251))
  const font: OsdFont = { format: 'new', tile: FHD_TILE, glyphs }
  const restored = await unpackFont(await packFont(font))

  expect(restored.tile).toBe(FHD_TILE)
  expect(restored.format).toBe('new')
  expect(restored.glyphs).toHaveLength(512)
  expect(restored.glyphs.every((glyph, i) => glyph.every((byte) => byte === i % 251))).toBe(true)
})
