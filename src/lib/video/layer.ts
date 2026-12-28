import { osdFrameAt, type LogScene } from '../ardupilot/log/scene'
import type { GlyphSet } from '../font/types'
import type { Cell, Display } from '../osd/display'
import { createHorizonPainter } from '../osd/horizon'
import { cellSize, createPainter, osdSize, type OsdContext } from '../osd/paint'
import { createRibbonPainter } from '../osd/ribbon'

import { joinRects, joinTouching, type Rect } from './frame'

export interface OsdScreen {
  display: Display
  scene: LogScene
}

type Cells = Map<number, Cell>

const NO_CELLS: Cells = new Map()

/** Paints a screen on a canvas of the size of the OSD. */
export function createLayerPainter(font: GlyphSet, { display, scene }: OsdScreen) {
  const { cellsAt, horizonAt, ribbonsAt } = scene
  const { width, height } = osdSize(font, display)
  const { cellWidth, cellHeight } = cellSize(font, display)
  const paintCells = createPainter(font, display)
  const paintHorizon = createHorizonPainter(font, display)
  const paintRibbon = createRibbonPainter(font, display)
  const canvas = new OffscreenCanvas(width, height)
  const cellsContext = canvas.getContext('2d')!
  let cells = NO_CELLS
  let cellAreas: Rect[] = []
  let smoothAreas: Rect[] = []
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
    cellAreas = joinTouching([...cells.keys()].map(areaOf))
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

    return areas.filter((area) => area !== null)
  }

  const paint = (context: OsdContext, time: number | null): Rect | null => {
    if (time === shownTime) {
      return null
    }

    shownTime = time

    const changed = updateCells(time === null ? null : osdFrameAt(time))
    const isSmooth = time !== null && Boolean(horizonAt ?? ribbonsAt)

    if (!changed && !isSmooth && smoothAreas.length === 0) {
      return null
    }

    context.clearRect(0, 0, width, height)

    const previousAreas = smoothAreas

    smoothAreas = isSmooth ? paintSmooth(context, time) : []
    context.drawImage(canvas, 0, 0)

    return [...previousAreas, ...smoothAreas].reduce(joinRects, changed)
  }

  return {
    /**
     * Shows a time of the log, or nothing without it. Returns the area that has changed, as the OSD
     * changes less often than the video.
     */
    paint,
    /** The areas that are not empty. They do not touch each other. */
    filledAreas: () => joinTouching([...cellAreas, ...smoothAreas]),
  }
}
