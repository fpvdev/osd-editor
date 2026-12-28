import type { GlyphSet } from '../font/types'

import type { Cell, Display } from './display'
import { cellSize, createStrip, type OsdContext } from './paint'

/** Rows above and below the crosshair. */
const REACH = 4.5

/** A horizon that is not bound to the cells of the display. */
export interface SmoothHorizon {
  /** The part of the horizon in the middle of a cell. */
  glyph: number
  /** The cell of the crosshair. */
  x: number
  y: number
  /** How many cells it is wide in level flight. In a turn it goes on to the edges of its area. */
  width: number
  /** Radians. */
  roll: number
  /** How many rows the horizon is above the crosshair, under any roll. */
  offset: number
}

/**
 * Draws the horizon under any angle with the glyph of the font. As in the goggles, it is not seen in
 * the cells of the crosshair and of other elements.
 */
export function createHorizonPainter(font: GlyphSet, display: Display) {
  const { cellWidth, cellHeight } = cellSize(font, display)
  let image: OffscreenCanvas | null = null
  let drawn: number | null = null

  /** Returns the area that the horizon stays in. */
  return (context: OsdContext, horizon: SmoothHorizon, cells: Map<number, Cell>) => {
    const { glyph, x, y, width, roll, offset } = horizon

    if (!font.glyphs[glyph]) {
      return null
    }

    if (!image || glyph !== drawn) {
      image = createStrip(font, [glyph])
      drawn = glyph
    }

    const centerX = (x + 0.5) * cellWidth
    const centerY = (y + 0.5) * cellHeight

    const area = {
      left: centerX - (width / 2) * cellWidth,
      top: centerY - REACH * cellHeight,
      width: width * cellWidth,
      height: 2 * REACH * cellHeight,
    }

    const middle = centerY - offset * cellHeight

    const isCovered = (along: number) => {
      const left = centerX + along * Math.cos(roll)
      const top = middle - along * Math.sin(roll)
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
    context.translate(centerX, middle)
    context.rotate(-roll)

    const longest = Math.hypot(area.width, area.height + 2 * Math.abs(offset) * cellHeight)
    const added = Math.ceil((longest - area.width) / 2 / cellWidth)

    for (let i = -added; i < width + added; i++) {
      const left = (i - width / 2) * cellWidth

      if (!isCovered(left + cellWidth / 2)) {
        context.drawImage(image, left, -cellHeight / 2, cellWidth, cellHeight)
      }
    }

    context.restore()

    return area
  }
}
