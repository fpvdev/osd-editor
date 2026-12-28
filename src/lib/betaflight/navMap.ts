/*
 * The map of the flight plan.
 * Ported from osd_nav_map.c of Betaflight 2026.12, licensed under GPL-3.0-or-later.
 * It has settings for the heading and the center, but no way to change them, so only the defaults
 * are here: north is up and the home point is in the center.
 */
import { clamp } from '../numbers'
import { roundEven, symbolText, type Part } from '../osd/firmware'

import type { FlightMap, MapPoint } from './readings'

const symbol = symbolText('betaflight')
const { abs, max, min } = Math

const COLUMNS = 14
const ROWS = 8
const INNER_COLUMNS = COLUMNS - 2
const INNER_ROWS = ROWS - 2
/** Characters are higher than wide. */
const CELL_ASPECT = 1.5
const MARGIN = 1.25
const MAX_MARKERS = 9
/** Centimeters. */
const OVER_HOME = 1000
const MIN_DISTANCE = 100

/** Meters. */
const SCALES = [
  ...[150, 200, 300, 400, 600, 800, 1200, 1600, 2400, 3200, 4800, 6400, 9600],
  ...[12800, 19200, 25600, 38400, 51200],
]
const RING_RADII = [25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000]

const HOME: MapPoint = [0, 0]

/** Places map points, given in centimeters from the home point, inside the frame. */
class Canvas {
  readonly rows = Array.from({ length: ROWS }, () => Array<string>(COLUMNS).fill(' '))
  readonly cellWidth: number
  readonly cellHeight: number
  /** The row of the last line in each column. */
  private readonly lines = new Map<number, number>()

  constructor(scale: number) {
    this.cellWidth = (scale * 100) / INNER_COLUMNS
    this.cellHeight = this.cellWidth * CELL_ASPECT
  }

  private toCell([east, north]: MapPoint): MapPoint {
    return [
      (INNER_COLUMNS - 1) / 2 + east / this.cellWidth,
      (INNER_ROWS - 1) / 2 - north / this.cellHeight,
    ]
  }

  private plot(column: number, row: number, text: string) {
    if (column >= 0 && column < INNER_COLUMNS && row >= 0 && row < INNER_ROWS) {
      this.rows[row + 1][column + 1] = text
    }
  }

  mark(point: MapPoint, text: string) {
    const [column, row] = this.toCell(point).map(roundEven)

    this.plot(column, row, text)
  }

  markInside(point: MapPoint, text: string) {
    const [column, row] = this.toCell(point).map(roundEven)

    this.plot(clamp(column, 0, INNER_COLUMNS - 1), clamp(row, 0, INNER_ROWS - 1), text)
  }

  write(row: number, column: number, text: string) {
    ;[...text].forEach((character, i) => {
      this.rows[row][column + i] = character
    })
  }

  /** The part of a line that is inside of the frame. */
  private clip([east, north]: MapPoint, [toEast, toNorth]: MapPoint) {
    const right = (INNER_COLUMNS / 2) * this.cellWidth
    const top = (INNER_ROWS / 2) * this.cellHeight
    const stepEast = toEast - east
    const stepNorth = toNorth - north
    let start = 0
    let end = 1

    const edges = [
      [-stepEast, east + right],
      [stepEast, right - east],
      [-stepNorth, north + top],
      [stepNorth, top - north],
    ]

    for (const [step, distance] of edges) {
      if (abs(step) < 1e-6) {
        if (distance < 0) {
          return null
        }
      } else if (step < 0) {
        start = max(start, distance / step)
      } else {
        end = min(end, distance / step)
      }
    }

    const at = (part: number) => this.toCell([east + part * stepEast, north + part * stepNorth])

    return start > end ? null : { from: at(start), to: at(end) }
  }

  private plotBar(column: number, exactRow: number, row: number) {
    const height = clamp(roundEven((exactRow - row + 0.5) * 8), 0, 8)

    this.plot(column, row, symbol('AH_BAR9_0', height))
  }

  line(start: MapPoint, end: MapPoint) {
    const clipped = this.clip(start, end)

    if (!clipped) {
      return
    }

    const [column, row] = clipped.from
    const columns = clipped.to[0] - column
    const rows = clipped.to[1] - row

    if (abs(columns) < 0.05 && abs(rows) < 0.05) {
      this.plotBar(roundEven(column), row, roundEven(row))
    } else if (abs(rows) <= abs(columns)) {
      this.flatLine(clipped.from, [columns, rows])
    } else {
      this.steepLine(clipped.from, [columns, rows])
    }
  }

  private flatLine([column, row]: MapPoint, [columns, rows]: MapPoint) {
    const first = roundEven(min(column, column + columns))
    const last = roundEven(max(column, column + columns))

    for (let x = first; x <= last; x++) {
      const exactRow = row + clamp((x - column) / columns, 0, 1) * rows
      const y = roundEven(exactRow)
      const previous = this.lines.get(x)

      if (previous !== undefined && abs(previous - y) <= 1) {
        continue
      }

      this.lines.set(x, y)
      this.plotBar(x, exactRow, y)
    }
  }

  private steepLine([column, row]: MapPoint, [columns, rows]: MapPoint) {
    const first = roundEven(min(row, row + rows))
    const last = roundEven(max(row, row + rows))

    for (let y = first; y <= last; y++) {
      const x = roundEven(column + clamp((y - row) / rows, 0, 1) * columns)

      this.plot(x, y, symbol('STICK_OVERLAY_VERTICAL'))
    }
  }
}

/** The narrowest map that shows all the points. */
function scaleFor(points: MapPoint[]) {
  const east = max(MIN_DISTANCE, ...points.map((point) => abs(point[0])))
  const north = max(MIN_DISTANCE, ...points.map((point) => abs(point[1])))
  const width = max(east, (north * INNER_COLUMNS) / (CELL_ASPECT * INNER_ROWS))
  const needed = roundEven((2 * width * MARGIN) / 100)

  return SCALES.find((scale) => needed <= scale) ?? SCALES[SCALES.length - 1]
}

function drawFrame(canvas: Canvas) {
  const edge = symbol('STICK_OVERLAY_HORIZONTAL').repeat(COLUMNS)

  canvas.write(0, 0, edge)
  canvas.write(ROWS - 1, 0, edge)

  for (let row = 1; row < ROWS - 1; row++) {
    canvas.write(row, 0, symbol('STICK_OVERLAY_VERTICAL'))
    canvas.write(row, COLUMNS - 1, symbol('STICK_OVERLAY_VERTICAL'))
  }

  canvas.write(0, 1, `N${symbol('ARROW_SMALL_UP')}`)
}

/** The width of the map, in the units of the pilot. */
function drawScale(canvas: Canvas, width: number, unit: string) {
  const isLong = width >= 10000

  const value = isLong
    ? `${Math.trunc(width / 1000)}.${Math.trunc((width % 1000) / 100)}K`
    : `${width}${unit}`

  const text = symbol('AH_LEFT') + value + symbol('AH_RIGHT')

  canvas.write(ROWS - 1, COLUMNS - 1 - text.length, text)
}

function drawRing(canvas: Canvas, scale: number) {
  const height = (INNER_ROWS * canvas.cellHeight) / 200
  const radius = RING_RADII.findLast((meters) => meters <= 0.85 * min(scale / 2, height))

  if (radius === undefined) {
    return
  }

  const distance = radius * 100
  const ticks: MapPoint[] = [
    [0, distance],
    [distance, 0],
    [0, -distance],
    [-distance, 0],
  ]

  ticks.forEach((tick) => canvas.mark(tick, '+'))
}

function drawCentered(canvas: Canvas, text: string) {
  canvas.write(ROWS / 2, Math.trunc((COLUMNS - text.length) / 2), text)
}

interface MapState {
  map: FlightMap
  hasFix: boolean
  hasHome: boolean
  /** The symbol of an arrow to the heading of the aircraft. */
  arrow: string
  toUnits: (meters: number) => number
  unit: string
}

export function drawNavMap({ map, hasFix, hasHome, arrow, toUnits, unit }: MapState): Part[] {
  const aircraft = hasFix && hasHome ? map.aircraft : HOME
  const waypoints = map.waypoints.slice(0, MAX_MARKERS)
  const scale = scaleFor([aircraft, ...(hasHome ? waypoints : [])])
  const canvas = new Canvas(scale)

  drawFrame(canvas)

  if (map.isScaleShown) {
    drawScale(canvas, roundEven(toUnits(scale)), unit)
  }

  if (!hasHome) {
    drawCentered(canvas, hasFix ? 'SET HOME' : 'WAIT GPS')
  } else {
    drawRing(canvas, scale)

    const trail = map.trail.map(([east, north]): MapPoint => [east * 100, north * 100])
    const path = hasFix && trail.length > 0 ? [...trail, aircraft] : trail

    path.slice(1).forEach((point, i) => canvas.line(path[i], point))

    waypoints.forEach((point, i) => {
      if (i !== map.hiddenWaypoint) {
        canvas.mark(point, String(i + 1))
      }
    })

    canvas.mark(HOME, symbol('HOMEFLAG'))

    if (hasFix) {
      const isOverHome = Math.hypot(...aircraft) < min(canvas.cellWidth, OVER_HOME)

      canvas.markInside(aircraft, isOverHome ? symbol('OVER_HOME') : arrow)
    } else {
      drawCentered(canvas, 'NO GPS')
    }
  }

  return canvas.rows.map((row, y) => ({ y, text: row.join('') }))
}
