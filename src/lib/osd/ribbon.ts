import type { GlyphSet } from '../font/types'

import type { Cell, Display } from './display'
import { osdSize, type OsdContext } from './paint'

/** A row of glyphs that slides behind a window and is not bound to the cells of the display. */
export interface Ribbon {
  glyphs: number[]
  /** The first cell of the window. */
  x: number
  y: number
  /** How many cells the window has. */
  visible: number
  /** The glyph at the left edge of the window, which can also be between two of them. */
  start: number
  /** Over how many cells the glyphs disappear at the left and at the right edge. */
  fades: [left: number, right: number]
}

function createStrip({ tile, glyphs }: GlyphSet, row: number[]) {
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

/** Cuts out the visible part of a strip and makes its ends transparent. */
function createWindow({ tile }: GlyphSet, { columns }: Display) {
  const canvas = new OffscreenCanvas(columns * tile.width, tile.height)
  const context = canvas.getContext('2d')!

  context.imageSmoothingQuality = 'high'

  return (strip: OffscreenCanvas, { visible, start, fades: [left, right] }: Ribbon) => {
    const width = visible * tile.width
    const fade = context.createLinearGradient(0, 0, width, 0)

    fade.addColorStop(0, 'transparent')
    fade.addColorStop(left / visible, 'black')
    fade.addColorStop(1 - right / visible, 'black')
    fade.addColorStop(1, 'transparent')
    context.fillStyle = fade
    context.globalCompositeOperation = 'copy'
    context.drawImage(strip, -start * tile.width, 0)
    context.globalCompositeOperation = 'destination-in'
    context.fillRect(0, 0, width, tile.height)

    return canvas
  }
}

/** Draws ribbons between the cells. They are not seen in the cells of other elements. */
export function createRibbonPainter(font: GlyphSet, display: Display) {
  const { tile } = font
  const { width, height } = osdSize(font, display)
  const cellWidth = width / display.columns
  const cellHeight = height / display.rows
  const cutOut = createWindow(font, display)
  const strips = new WeakMap<number[], OffscreenCanvas>()

  const stripOf = (glyphs: number[]) => {
    const strip = strips.get(glyphs) ?? createStrip(font, glyphs)

    strips.set(glyphs, strip)

    return strip
  }

  /** Returns the area of the ribbon. */
  return (context: OsdContext, ribbon: Ribbon, cells: Map<number, Cell>) => {
    const { glyphs, x, y, visible } = ribbon

    const area = {
      left: x * cellWidth,
      top: y * cellHeight,
      width: visible * cellWidth,
      height: cellHeight,
    }

    context.save()
    context.beginPath()

    for (let column = x; column < x + visible; column++) {
      if (!cells.has(y * display.columns + column)) {
        context.rect(column * cellWidth, area.top, cellWidth, cellHeight)
      }
    }

    context.clip()
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      cutOut(stripOf(glyphs), ribbon),
      0,
      0,
      visible * tile.width,
      tile.height,
      area.left,
      area.top,
      area.width,
      area.height,
    )
    context.restore()

    return area
  }
}
