import type { GlyphSet } from '../font/types'
import type { LogScene } from '../log/scene'
import { PICTURE, type Area, type Cell, type Display } from '../osd/display'
import { createHorizonPainter } from '../osd/horizon'
import { cellSize, createPainter, osdSize, type OsdContext } from '../osd/paint'
import { createRibbonPainter } from '../osd/ribbon'

import { joinRects, joinTouching, type Rect, type Size } from './frame'
import type { Overlay } from './overlay'

export interface OsdScreen {
  display: Display
  scene: LogScene
  overlays: Overlay[]
}

type Cells = Map<number, Cell>

const NO_CELLS: Cells = new Map()

/**
 * The cells of the display and the ones around it that the frame also shows. Overlays can go there.
 * The picture in the goggles is a part of the frame.
 */
export function cellsInFrame(display: Display, picture: Rect): Area {
  const width = PICTURE.width / picture.width
  const height = PICTURE.height / picture.height
  const left = -picture.left * width - display.left
  const top = -picture.top * height - display.top

  const x = Math.min(0, Math.floor(left / display.cellWidth))
  const y = Math.min(0, Math.floor(top / display.cellHeight))
  const endX = Math.max(display.columns, Math.ceil((left + width) / display.cellWidth))
  const endY = Math.max(display.rows, Math.ceil((top + height) / display.cellHeight))

  return { x, y, columns: endX - x, rows: endY - y }
}

const scaleArea = (area: Area, cellWidth: number, cellHeight: number): Rect => ({
  left: area.x * cellWidth,
  top: area.y * cellHeight,
  width: area.columns * cellWidth,
  height: area.rows * cellHeight,
})

/** The size of a canvas with these cells. */
export function layerSize(font: GlyphSet, display: Display, area: Area): Size {
  const { cellWidth, cellHeight } = cellSize(font, display)
  const { width, height } = scaleArea(area, cellWidth, cellHeight)

  return { width, height }
}

/** Where the canvas is on the picture in the goggles. */
export function layerPlace({ left, top, cellWidth, cellHeight }: Display, area: Area): Rect {
  const place = scaleArea(area, cellWidth, cellHeight)

  return { ...place, left: left + place.left, top: top + place.top }
}

/** Paints a screen on a canvas with these cells. */
export function createLayerPainter(font: GlyphSet, screen: OsdScreen, area: Area) {
  const { display, scene, overlays } = screen
  const { frameAt, cellsAt, horizonAt, ribbonsAt } = scene
  const { width, height } = osdSize(font, display)
  const { cellWidth, cellHeight } = cellSize(font, display)
  const whole = scaleArea(area, cellWidth, cellHeight)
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
  let shownVersion = 0

  const areaOf = (position: number): Rect => ({
    left: (position % display.columns) * cellWidth,
    top: Math.floor(position / display.columns) * cellHeight,
    width: cellWidth,
    height: cellHeight,
  })

  const onCanvas = (rect: Rect): Rect => ({
    ...rect,
    left: rect.left - whole.left,
    top: rect.top - whole.top,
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

  const paintOverlay = (context: OsdContext, overlay: Overlay, time: number): Rect => {
    const rect = scaleArea(overlay.area, cellWidth, cellHeight)

    context.save()
    context.translate(rect.left, rect.top)
    context.scale(cellWidth / display.cellWidth, cellHeight / display.cellHeight)
    overlay.paint(context, time)
    context.restore()

    return rect
  }

  /** Paints what moves smoothly under the cells and returns where it is. */
  const paintSmooth = (context: OsdContext, time: number) => {
    // Goggles show nothing of it around the display.
    context.save()
    context.beginPath()
    context.rect(0, 0, width, height)
    context.clip()

    const areas = [
      horizonAt && paintHorizon(context, horizonAt(time), cells),
      ...(ribbonsAt?.(time) ?? []).map((ribbon) => paintRibbon(context, ribbon, cells)),
    ]

    context.restore()

    return areas.filter((area) => area !== null)
  }

  const paint = (context: OsdContext, time: number | null): Rect | null => {
    const version = overlays.reduce((sum, overlay) => sum + (overlay.version?.() ?? 0), 0)

    if (time === shownTime && version === shownVersion) {
      return null
    }

    shownTime = time
    shownVersion = version

    const changed = updateCells(time === null ? null : frameAt(time))
    const isMoving = time !== null && Boolean(horizonAt ?? ribbonsAt ?? overlays[0])

    if (!changed && !isMoving && movingAreas.length === 0) {
      return null
    }

    context.save()
    context.translate(-whole.left, -whole.top)
    context.clearRect(whole.left, whole.top, whole.width, whole.height)

    const previousAreas = movingAreas
    const smoothAreas = isMoving ? paintSmooth(context, time) : []

    context.drawImage(canvas, 0, 0)

    const overlayAreas = isMoving
      ? overlays.map((overlay) => paintOverlay(context, overlay, time))
      : []

    context.restore()
    movingAreas = [...smoothAreas, ...overlayAreas]

    const painted = [...previousAreas, ...movingAreas].reduce<Rect | null>(joinRects, changed)

    return painted && onCanvas(painted)
  }

  return {
    /**
     * Shows a time of the log, or nothing without it. Returns the area that has changed, as the OSD
     * changes less often than the video.
     */
    paint,
    /** The areas that are not empty. They do not touch each other. */
    filledAreas: () => joinTouching([...cellAreas, ...movingAreas]).map(onCanvas),
  }
}
