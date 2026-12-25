import { encode } from 'fast-png'
import { zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'

import { buildPackage, cleanName } from '../../export'
import { findFonts, unzipFonts } from '../archive'
import { loadFiles } from '../load'
import { FHD_TILE, HD_TILE, type OsdFont, type TileSize } from '../types'

const bin = ({ width, height }: TileSize, value: number) =>
  new Uint8Array(width * height * 4 * 256).fill(value)

const image = (width: number, height: number) =>
  encode({ width, height, data: new Uint8Array(width * height * 4), channels: 4 })

describe('findFonts', () => {
  it.each(['walksnail', 'hdzero', 'wtfos', 'wtfos-bin', 'haloos'] as const)(
    'takes 1080p from our %s export',
    (target) => {
      const glyph = new Uint8ClampedArray(HD_TILE.width * HD_TILE.height * 4)
      const font: OsdFont = { format: 'new', tile: HD_TILE, glyphs: Array(512).fill(glyph) }
      const fonts = findFonts(unzipFonts(buildPackage(target, font, 'inav', 'My_font'), 'a.zip'))

      expect(fonts).toHaveLength(1)
      expect(fonts[0].tile).toBe(FHD_TILE)
      expect(fonts[0].files).toHaveLength(target === 'wtfos-bin' ? 2 : 1)
    },
  )

  it('joins page files, lists every font and skips other files', () => {
    const archive = zipSync({
      'pack/font_hd.bin': bin(HD_TILE, 1),
      'pack/font_hd_2.bin': bin(HD_TILE, 2),
      'pack/font.bin': bin(FHD_TILE, 3),
      'pack/font_2.bin': bin(FHD_TILE, 4),
      'pack/other_24.png': image(24, 36 * 256),
      'pack/preview.png': image(100, 100),
      'pack/readme.txt': new Uint8Array(10),
      '__MACOSX/pack/._other_24.png': image(24, 36 * 256),
    })

    const fonts = findFonts(unzipFonts(archive, 'a.zip'))

    expect(fonts.map(({ name, tile }) => [name, tile])).toEqual([
      ['font.bin', FHD_TILE],
      ['other_24.png', HD_TILE],
    ])

    expect(fonts[0].files.map(([first]) => first)).toEqual([3, 4])
  })
})

it('names a font after its archive', async () => {
  const load = (files: Record<string, Uint8Array>) =>
    loadFiles([new File([zipSync(files)], 'Race_hdzero (1).zip')], async (fonts) => fonts[0])

  const single = await load({ 'INAV_000.bin': bin(HD_TILE, 1) })
  const several = await load({ 'INAV_000.bin': bin(HD_TILE, 1), 'other.bin': bin(HD_TILE, 2) })

  expect(single).toMatchObject({ name: 'Race_hdzero (1).zip', firmware: 'inav' })
  expect(cleanName(single!.name)).toBe('Race')
  expect(several!.name).toBe('Race_hdzero (1) / INAV_000.bin')
})
