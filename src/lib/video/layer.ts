import type { GlyphSet } from '../font/types'
import { osdFrameAt, type LogScene } from '../log/scene'
import type { Cell, Display } from '../osd/display'
import { createHorizonPainter } from '../osd/horizon'
import { cellSize, createPainter, osdSize, type OsdContext } from '../osd/paint'
import { createRibbonPainter } from '../osd/ribbon'

import { joinRects, joinTouching, type Rect } from './frame'
import type { Overlay } from './overlay'

export interface OsdScreen {
  display: Display
  scene: LogScene
  overlays: Overlay[]
}

type Cells = Map<number, Cell>

const NO_CELLS: Cells = new Map()

/** Paints a screen on a canvas of the size of the OSD. */
export function createLayerPainter(font: GlyphSet, { display, scene, overlays }: OsdScreen) {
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
  /** The areas of what does not stay in the cells. */
  let movingAreas: Rect[] = []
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

  const paintOverlay = (context: OsdContext, { area, paint }: Overlay, time: number): Rect => {
    const left = area.x * cellWidth
    const top = area.y * cellHeight

    context.save()
    context.translate(left, top)
    context.scale(cellWidth / display.cellWidth, cellHeight / display.cellHeight)
    paint(context, time)
    context.restore()

    return { left, top, width: area.columns * cellWidth, height: area.rows * cellHeight }
  }

  /** Paints what moves smoothly under the cells and returns where it is. */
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
    const isMoving = time !== null && Boolean(horizonAt ?? ribbonsAt ?? overlays[0])

    if (!changed && !isMoving && movingAreas.length === 0) {
      return null
    }

    context.clearRect(0, 0, width, height)

    const previousAreas = movingAreas
    const smoothAreas = isMoving ? paintSmooth(context, time) : []

    context.drawImage(canvas, 0, 0)

    const overlayAreas = isMoving
      ? overlays.map((overlay) => paintOverlay(context, overlay, time))
      : []

    movingAreas = [...smoothAreas, ...overlayAreas]

    return [...previousAreas, ...movingAreas].reduce(joinRects, changed)
  }

  return {
    /**
     * Shows a time of the log, or nothing without it. Returns the area that has changed, as the OSD
     * changes less often than the video.
     */
    paint,
    /** The areas that are not empty. They do not touch each other. */
    filledAreas: () => joinTouching([...cellAreas, ...movingAreas]),
  }
}
