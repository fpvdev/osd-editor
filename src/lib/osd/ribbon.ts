import type { GlyphSet } from '../font/types'

import type { Cell, Display } from './display'
import { cellSize, createStrip, type OsdContext } from './paint'

interface Gap {
  cell: number
  /** The part of the cell above and below the symbol. */
  edge: number
  fade: number
}

/** Glyphs that slide behind a window and are not bound to the cells of the display. */
export interface Ribbon {
  glyphs: number[]
  /** The glyphs go down instead of to the right. */
  isVertical?: boolean
  /** The first cell of the window. */
  x: number
  y: number
  /** How many cells the window has. */
  visible: number
  /** The glyph at the beginning of the window, which can also be between two of them. */
  start: number
  /** Over how many cells the glyphs disappear at both ends. */
  fades: [start: number, end: number]
  /** A cell with a symbol of the same element. The glyphs disappear shortly before the symbol. */
  gap?: Gap
}

/** Cuts out the visible part of the glyphs and makes its ends transparent. */
function createWindow(font: GlyphSet, { glyphs, visible, isVertical = false }: Ribbon) {
  const { tile } = font
  const strip = createStrip(font, glyphs, isVertical)
  const width = isVertical ? tile.width : visible * tile.width
  const height = isVertical ? visible * tile.height : tile.height
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d')!

  context.imageSmoothingQuality = 'high'

  return ({ start, fades: [first, last], gap }: Ribbon) => {
    const fade = isVertical
      ? context.createLinearGradient(0, 0, 0, height)
      : context.createLinearGradient(0, 0, width, 0)

    fade.addColorStop(0, 'transparent')
    fade.addColorStop(first / visible, 'black')

    if (gap) {
      const from = gap.cell + gap.edge
      const to = gap.cell + 1 - gap.edge

      fade.addColorStop((from - gap.fade) / visible, 'black')
      fade.addColorStop(from / visible, 'transparent')
      fade.addColorStop(to / visible, 'transparent')
      fade.addColorStop((to + gap.fade) / visible, 'black')
    }

    fade.addColorStop(1 - last / visible, 'black')
    fade.addColorStop(1, 'transparent')
    context.fillStyle = fade
    context.globalCompositeOperation = 'copy'
    context.drawImage(
      strip,
      isVertical ? 0 : -start * tile.width,
      isVertical ? -start * tile.height : 0,
    )
    context.globalCompositeOperation = 'destination-in'
    context.fillRect(0, 0, width, height)

    return canvas
  }
}

type Window = ReturnType<typeof createWindow>

/** Draws ribbons between the cells. They are not seen in the cells of other elements. */
export function createRibbonPainter(font: GlyphSet, display: Display) {
  const { cellWidth, cellHeight } = cellSize(font, display)
  const windows = new WeakMap<number[], Window>()

  const windowOf = (ribbon: Ribbon) => {
    const cutOut = windows.get(ribbon.glyphs) ?? createWindow(font, ribbon)

    windows.set(ribbon.glyphs, cutOut)

    return cutOut
  }

  /** Returns the area of the ribbon. */
  return (context: OsdContext, ribbon: Ribbon, cells: Map<number, Cell>) => {
    const { x, y, visible, isVertical, gap } = ribbon

    const area = {
      left: x * cellWidth,
      top: y * cellHeight,
      width: isVertical ? cellWidth : visible * cellWidth,
      height: isVertical ? visible * cellHeight : cellHeight,
    }

    context.save()
    context.beginPath()

    for (let i = 0; i < visible; i++) {
      const column = isVertical ? x : x + i
      const row = isVertical ? y + i : y

      if (i === gap?.cell || !cells.has(row * display.columns + column)) {
        context.rect(column * cellWidth, row * cellHeight, cellWidth, cellHeight)
      }
    }

    context.clip()
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(windowOf(ribbon)(ribbon), area.left, area.top, area.width, area.height)
    context.restore()

    return area
  }
}
