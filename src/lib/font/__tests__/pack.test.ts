import { expect, it } from 'vitest'

import { historyReducer, startHistory } from '../../edit/history'
import { packHistory, unpackHistory } from '../pack'
import { FHD_TILE, type OsdFont } from '../types'

const SIZE = FHD_TILE.width * FHD_TILE.height * 4
const glyph = (value: number) => new Uint8ClampedArray(SIZE).fill(value)

const edit = (count: number) => {
  const glyphs = Array.from({ length: 256 }, (_, i) => glyph(i % 251))
  const font: OsdFont = { format: 'new', tile: FHD_TILE, glyphs }

  return Array.from({ length: count }).reduce(
    (history: ReturnType<typeof startHistory>, _, i) =>
      historyReducer(history, { type: 'apply', changes: new Map([[7, glyph(100 + i)]]) }),
    startHistory(font),
  )
}

const values = (fonts: OsdFont[]) => fonts.map(({ glyphs }) => glyphs[7][0])

it('restores a font with its undo and redo steps', async () => {
  const history = historyReducer(edit(3), { type: 'undo' })
  const restored = await unpackHistory(await packHistory(history))

  expect(restored.present.tile).toBe(FHD_TILE)
  expect(restored.present.format).toBe('new')
  expect(restored.present.glyphs).toEqual(history.present.glyphs)
  expect(values(restored.past)).toEqual([7, 100])
  expect(values(restored.future)).toEqual([102])
})

it('keeps the first state of a long history', async () => {
  const restored = await unpackHistory(await packHistory(edit(60)))

  expect(restored.past).toHaveLength(50)
  expect(values(restored.past.slice(0, 2))).toEqual([7, 110])
  expect(values([restored.present])).toEqual([159])
})
