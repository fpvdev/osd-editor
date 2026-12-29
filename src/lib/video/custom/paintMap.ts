import type { FlightPath } from '../../log/flightPath'
import type { OsdContext } from '../../osd/paint'
import type { Overlay } from '../overlay'

import { createMapPicture } from './mapPicture'
import type { MapStyle } from './mapStyles'
import { tilesVersion } from './mapTiles'
import {
  createAircraftPainter,
  MIN_STEP,
  paintArrow,
  paintHouse,
  SHADOW,
  SHADOW_EDGE,
  stroke,
  thinOut,
  type AircraftId,
  type Point,
  type Stroke,
  type TimedPoint,
} from './paintMarks'
import { translucent } from './paintStick'
import { createWaypointPainter } from './paintWaypoints'

export interface MapLook {
  aircraft: AircraftId
  /** Of the aircraft. */
  color: string
  hasPath: boolean
  flown: string
  home: string
  hasWaypoints: boolean
  waypointColor: string
  /** Null without a map from the internet. */
  style: MapStyle | null
  background: string
  /** Of the background, in percent. */
  opacity: number
  /** The opacity is in percent, and the width in pixels of the picture. */
  outline: Stroke & { opacity: number }
  isRound: boolean
}

interface MapOptions {
  look: MapLook
  /** Pixels of the picture. */
  side: number
  /** How many meters the map shows from side to side. */
  meters: number
  path: FlightPath
  /** Radians from north. */
  headingAt: (time: number) => number
  /** The direction that is up. Null when it is always north. */
  turnAt: ((time: number) => number) | null
}

/** Pixels of the picture. */
const CORNER = 16
const LINE = 3
/** How far the marks stay away from the outline. */
const INSET = 18

/** Without a map its lines show the movement. */
const GRID_CELLS = 4
const GRID_COLOR = 'rgb(255 255 255 / 0.16)'

const NORTH_FONT = 15

/** The shape of the map, or a smaller one inside it. */
function shapeOf(side: number, isRound: boolean, inset = 0) {
  const shape = new Path2D()

  if (isRound) {
    shape.arc(side / 2, side / 2, side / 2 - inset, 0, 2 * Math.PI)
  } else {
    shape.roundRect(inset, inset, side - 2 * inset, side - 2 * inset, CORNER - inset)
  }

  return shape
}

/** How many points are looked at together. */
const CHUNK = 64

/** Finds the flown path next to the aircraft, as the whole path would take long to draw. */
function createNearPath(points: TimedPoint[], reach: number) {
  const chunks = Array.from({ length: Math.ceil(points.length / CHUNK) }, (_, i) => {
    // Each part begins where the previous one ends.
    const part = points.slice(Math.max(0, i * CHUNK - 1), (i + 1) * CHUNK)
    const columns = part.map(({ x }) => x)
    const rows = part.map(({ y }) => y)

    return {
      part,
      left: Math.min(...columns),
      right: Math.max(...columns),
      top: Math.min(...rows),
      bottom: Math.max(...rows),
    }
  })

  return ({ x, y }: Point, time: number) => {
    const line = new Path2D()
    const flown = chunks.filter(({ part }) => part[0].time <= time)

    const near = flown.filter(
      ({ left, right, top, bottom }, i) =>
        i === flown.length - 1 ||
        (left < x + reach && right > x - reach && top < y + reach && bottom > y - reach),
    )

    for (const { part } of near) {
      line.moveTo(part[0].x, part[0].y)

      for (const point of part) {
        if (point.time <= time) {
          line.lineTo(point.x, point.y)
        }
      }
    }

    line.lineTo(x, y)

    return line
  }
}

function paintGrid(context: OsdContext, { x, y }: Point, side: number) {
  const cell = side / GRID_CELLS
  const grid = new Path2D()

  // A turned map shows more than its sides.
  for (let i = -GRID_CELLS; i <= GRID_CELLS; i++) {
    const left = i * cell - (x % cell)
    const top = i * cell - (y % cell)

    grid.moveTo(left, -side)
    grid.lineTo(left, side)
    grid.moveTo(-side, top)
    grid.lineTo(side, top)
  }

  stroke(context, grid, { color: GRID_COLOR, width: 1 })
}

function paintText(context: OsdContext, text: string, { x, y }: Point) {
  context.strokeStyle = SHADOW
  context.lineWidth = 3
  context.lineJoin = 'round'
  context.fillStyle = 'white'
  context.strokeText(text, x, y)
  context.fillText(text, x, y)
}

/** Draws a map that moves under the aircraft, from the corner of its area. */
export function createMapPainter(options: MapOptions): Omit<Overlay, 'area'> {
  const { look, side, meters, path, headingAt, turnAt } = options
  const { aircraft, color, hasPath, flown, home, style, background, opacity, outline, isRound } =
    look
  const metersPerPixel = meters / side
  const middle = side / 2
  const inset = INSET + outline.width
  const reach = isRound || !turnAt ? middle : middle * Math.SQRT2
  const shape = shapeOf(side, isRound)
  const middleOfOutline = shapeOf(side, isRound, outline.width / 2)
  const paintAircraft = createAircraftPainter(aircraft, { color, edge: 'white' })

  const place = ({ north, east }: { north: number; east: number }): Point => ({
    x: east / metersPerPixel,
    y: -north / metersPerPixel,
  })

  const points = path.points.map((point) => ({ ...place(point), time: point.time }))
  const nearPath = createNearPath(thinOut(points, MIN_STEP), reach)
  const homePoint = path.home && place(path.home)

  const waypoints =
    look.hasWaypoints &&
    createWaypointPainter(
      path.waypoints.map((waypoint) => ({ ...place(waypoint), number: waypoint.number })),
      look.waypointColor,
    )

  const map =
    style && createMapPicture(style, { start: path.placeAt(points[0].time), reach, metersPerPixel })

  /** Shows the home, or an arrow to it at the edge. */
  const paintHome = (context: OsdContext, { x, y }: Point, turn: number) => {
    const distance = Math.hypot(x, y)
    const heading = Math.atan2(x, -y) - turn
    const right = Math.sin(heading)
    const down = -Math.cos(heading)
    const longest = isRound ? 1 : Math.max(Math.abs(right), Math.abs(down))
    const shown = Math.min(distance, (middle - inset) / longest)
    const point = { x: middle + right * shown, y: middle + down * shown }

    if (shown < distance) {
      paintArrow(context, point, heading, home)
    } else {
      paintHouse(context, point, home)
    }
  }

  const paintNorth = (context: OsdContext, turn: number) => {
    context.font = `600 ${NORTH_FONT}px system-ui, sans-serif`
    context.textAlign = 'center'
    context.textBaseline = 'middle'

    const right = Math.sin(-turn)
    const down = -Math.cos(turn)
    const longest = isRound ? 1 : Math.max(Math.abs(right), Math.abs(down))
    const distance = (middle - inset * 0.75) / longest

    paintText(context, 'N', { x: middle + right * distance, y: middle + down * distance })
  }

  const paint = (context: OsdContext, time: number) => {
    const position = place(path.pointAt(time))
    const heading = headingAt(time)
    const turn = turnAt?.(time) ?? 0

    context.save()
    context.clip(shape)
    context.fillStyle = translucent(background, style ? 100 : opacity)
    context.fill(shape)
    context.translate(middle, middle)
    context.rotate(-turn)

    if (map) {
      map.drawOn(context, path.placeAt(time))
    } else {
      paintGrid(context, position, side)
    }

    // From here on the start of the path is the origin.
    context.translate(-position.x, -position.y)

    if (waypoints) {
      waypoints.paintWay(context)
    }

    if (hasPath) {
      const line = nearPath(position, time)

      stroke(context, line, { color: SHADOW, width: LINE + 2 * SHADOW_EDGE })
      stroke(context, line, { color: flown, width: LINE })
    }

    if (waypoints) {
      waypoints.paintMarks(context, turn)
    }

    context.restore()

    if (outline.width > 0) {
      stroke(context, middleOfOutline, {
        color: translucent(outline.color, outline.opacity),
        width: outline.width,
      })
    }

    if (turnAt) {
      paintNorth(context, turn)
    }

    if (homePoint) {
      paintHome(context, { x: homePoint.x - position.x, y: homePoint.y - position.y }, turn)
    }

    paintAircraft(context, { x: middle, y: middle }, heading - turn)
  }

  if (!map) {
    return { paint }
  }

  return {
    paint,
    version: tilesVersion,
    load: (signal) => {
      const margin = middle / 2
      const stops = thinOut(points, margin)

      return map.load(
        stops.map(({ time }) => path.placeAt(time)),
        margin,
        signal,
      )
    },
  }
}
