import { osdFrameAt, type LogScene } from '../ardupilot/log/scene'
import type { GlyphSet } from '../font/types'
import type { Cell, Display } from '../osd/display'
import { createHorizonPainter } from '../osd/horizon'
import { createPainter, osdSize, type OsdContext } from '../osd/paint'
import { createRibbonPainter } from '../osd/ribbon'

import { joinRects, type Rect } from './frame'

export interface OsdScreen {
  display: Display
  scene: LogScene
}

type Cells = Map<number, Cell>

const NO_CELLS: Cells = new Map()

/**
 * Paints a screen at a time of the log on a canvas of the size of the OSD, or clears it without a
 * time. Returns the area that has changed, as the OSD changes less often than the video.
 */
export function createLayerPainter(font: GlyphSet, { display, scene }: OsdScreen) {
  const { cellsAt, horizonAt, ribbonsAt } = scene
  const { width, height } = osdSize(font, display)
  const cellWidth = width / display.columns
  const cellHeight = height / display.rows
  const paintCells = createPainter(font, display)
  const paintHorizon = createHorizonPainter(font, display)
  const paintRibbon = createRibbonPainter(font, display)
  const canvas = new OffscreenCanvas(width, height)
  const cellsContext = canvas.getContext('2d')!
  let cells = NO_CELLS
  let smoothArea: Rect | null = null
  let shownFrame: number | null = null
  let shownTime: number | null = null

  const areaOf = (position: number): Rect => ({
    left: (position % display.columns) * cellWidth,
    top: Math.floor(position / display.columns) * cellHeight,
    width: cellWidth,
    height: cellHeight,
  })

  /** Paints the cells when they are new and returns where they differ. */
  const updateCells = (frame: number | null) => {
    if (frame === shownFrame) {
      return null
    }

    const previous = cells

    cells = frame === null ? NO_CELLS : cellsAt(frame)
    shownFrame = frame
    paintCells(cellsContext, cells)

    return [...new Set([...previous.keys(), ...cells.keys()])]
      .filter((position) => previous.get(position)?.glyph !== cells.get(position)?.glyph)
      .map(areaOf)
      .reduce(joinRects, null)
  }

  /** Paints what does not stay in the cells and returns where it is. */
  const paintSmooth = (context: OsdContext, time: number) => {
    const areas = [
      horizonAt && paintHorizon(context, horizonAt(time), cells),
      ...(ribbonsAt?.(time) ?? []).map((ribbon) => paintRibbon(context, ribbon, cells)),
    ]

    return areas.filter((area) => area !== null).reduce<Rect | null>(joinRects, null)
  }

  return (context: OsdContext, time: number | null): Rect | null => {
    if (time === shownTime) {
      return null
    }

    shownTime = time

    let changed = updateCells(time === null ? null : osdFrameAt(time))
    const isSmooth = time !== null && Boolean(horizonAt ?? ribbonsAt)

    if (!changed && !isSmooth && !smoothArea) {
      return null
    }

    context.clearRect(0, 0, width, height)

    if (smoothArea) {
      changed = joinRects(changed, smoothArea)
    }

    smoothArea = isSmooth ? paintSmooth(context, time) : null

    if (smoothArea) {
      changed = joinRects(changed, smoothArea)
    }

    context.drawImage(canvas, 0, 0)

    return changed
  }
}
