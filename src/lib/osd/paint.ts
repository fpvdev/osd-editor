import type { GlyphSet, TileSize } from '../font/types'

import type { Cell, Display } from './display'

/** Analog fonts have large pixels. Enlarged by a whole number, they stay sharp and even. */
const ANALOG_SCALE = 6

function enlarge(pixels: Uint8ClampedArray, { width, height }: TileSize, scale: number) {
  const image = new ImageData(width * scale, height * scale)
  const source = new Uint32Array(pixels.slice().buffer)
  const target = new Uint32Array(image.data.buffer)

  for (let i = 0; i < target.length; i++) {
    const x = Math.floor((i % image.width) / scale)
    const y = Math.floor(i / image.width / scale)

    target[i] = source[y * width + x]
  }

  return image
}

export type OsdContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export function cellSize({ tile }: GlyphSet, { video }: Display) {
  const scale = video ? ANALOG_SCALE : 1

  return { cellWidth: tile.width * scale, cellHeight: tile.height * scale }
}

/** The size of a canvas with all characters of the display. */
export function osdSize(font: GlyphSet, display: Display) {
  const { cellWidth, cellHeight } = cellSize(font, display)

  return { width: display.columns * cellWidth, height: display.rows * cellHeight }
}

/** Puts glyphs next to each other in an image. */
export function createStrip({ tile, glyphs }: GlyphSet, row: number[]) {
  const strip = new OffscreenCanvas(tile.width * row.length, tile.height)
  const context = strip.getContext('2d')!

  for (const [i, glyph] of row.entries()) {
    if (glyphs[glyph]) {
      const pixels = new Uint8ClampedArray(glyphs[glyph])

      context.putImageData(new ImageData(pixels, tile.width, tile.height), i * tile.width, 0)
    }
  }

  return strip
}

/** Paints the characters on a canvas of the size above. */
export function createPainter({ tile, glyphs }: GlyphSet, { columns, video }: Display) {
  const scale = video ? ANALOG_SCALE : 1
  const images = new Map<number, ImageData>()

  const imageOf = (glyph: number) => {
    let image = images.get(glyph)

    if (!image) {
      image = enlarge(glyphs[glyph], tile, scale)
      images.set(glyph, image)
    }

    return image
  }

  return (context: OsdContext, cells: Map<number, Cell>) => {
    context.clearRect(0, 0, context.canvas.width, context.canvas.height)

    for (const [position, { glyph }] of cells) {
      if (!glyphs[glyph]) {
        continue
      }

      const x = (position % columns) * tile.width * scale
      const y = Math.floor(position / columns) * tile.height * scale

      context.putImageData(imageOf(glyph), x, y)
    }
  }
}
