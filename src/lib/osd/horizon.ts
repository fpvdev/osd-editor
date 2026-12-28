import type { GlyphSet } from '../font/types'

import type { Cell, Display } from './display'
import { osdSize, type OsdContext } from './paint'

const GLYPHS = 9
const REACH = GLYPHS / 2

/** A horizon that is not bound to the cells of the display. */
export interface SmoothHorizon {
  /** The part of the horizon in the middle of a cell. */
  glyph: number
  /** The cell of the crosshair. */
  x: number
  y: number
  /** Radians. */
  roll: number
  /** How many rows the horizon is above the crosshair in level flight. */
  offset: number
}

/**
 * Draws the horizon under any angle with the glyph of the font. As in the goggles, it is not seen in
 * the cells of the crosshair and of other elements.
 */
export function createHorizonPainter(font: GlyphSet, display: Display) {
  const { tile, glyphs } = font
  const { width, height } = osdSize(font, display)
  const cellWidth = width / display.columns
  const cellHeight = height / display.rows
  const image = new OffscreenCanvas(tile.width, tile.height)
  let drawn: number | null = null

  /** Returns the area that the horizon stays in. */
  return (context: OsdContext, horizon: SmoothHorizon, cells: Map<number, Cell>) => {
    const { glyph, x, y, roll, offset } = horizon

    if (!glyphs[glyph]) {
      return null
    }

    if (glyph !== drawn) {
      const pixels = new Uint8ClampedArray(glyphs[glyph])

      image.getContext('2d')!.putImageData(new ImageData(pixels, tile.width, tile.height), 0, 0)
      drawn = glyph
    }

    const centerX = (x + 0.5) * cellWidth
    const centerY = (y + 0.5) * cellHeight

    const area = {
      left: centerX - REACH * cellWidth,
      top: centerY - REACH * cellHeight,
      width: GLYPHS * cellWidth,
      height: GLYPHS * cellHeight,
    }

    const isCovered = (along: number) => {
      const up = offset * cellHeight
      const left = centerX + along * Math.cos(roll) - up * Math.sin(roll)
      const top = centerY - along * Math.sin(roll) - up * Math.cos(roll)
      const column = Math.floor(left / cellWidth)
      const row = Math.floor(top / cellHeight)

      return cells.has(row * display.columns + column)
    }

    context.save()
    context.beginPath()
    context.rect(area.left, area.top, area.width, area.height)
    context.clip()
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.translate(centerX, centerY)
    context.rotate(-roll)
    context.translate(0, -offset * cellHeight)

    for (let i = 0; i < GLYPHS; i++) {
      const left = (i - REACH) * cellWidth

      if (!isCovered(left + cellWidth / 2)) {
        context.drawImage(image, left, -cellHeight / 2, cellWidth, cellHeight)
      }
    }

    context.restore()

    return area
  }
}
