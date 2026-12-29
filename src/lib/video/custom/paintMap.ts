import type { FlightPath } from '../../log/flightPath'
import type { OsdContext } from '../../osd/paint'
import type { Overlay } from '../overlay'

import { createMapPicture } from './mapPicture'
import type { MapStyle } from './mapStyles'
import { tilesVersion } from './mapTiles'
import { createFlownPathPainter } from './paintFlownPath'
import {
  createAircraftPainter,
  MIN_STEP,
  paintArrow,
  paintHouse,
  SHADOW,
  stroke,
  thinOut,
  type AircraftId,
  type Point,
  type Stroke,
} from './paintMarks'
import { translucent } from './paintStick'
import { createWaypointPainter } from './paintWaypoints'

export interface MapLook {
  aircraft: AircraftId
  /** Of the aircraft. */
  color: string
  hasPath: boolean
  flown: string
  /** Of a place where the aircraft was once, in percent. */
  flownOpacity: number
  home: string
  hasWaypoints: boolean
  waypointColor: string
  /** Null without a map from the internet. */
  style: MapStyle | null
  /** Percent. */
  styleOpacity: number
  /** It is shown only without a map. */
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

  const paintFlown = createFlownPathPainter({
    points: thinOut(points, MIN_STEP),
    reach,
    side,
    color: flown,
    opacity: look.flownOpacity,
  })

  const homePoint = path.home && place(path.home)

  const waypoints =
    look.hasWaypoints &&
    createWaypointPainter(
      path.waypoints.map((waypoint) => ({ ...place(waypoint), number: waypoint.number })),
      look.waypointColor,
    )

  const map =
    style &&
    createMapPicture(style, {
      start: path.placeAt(points[0].time),
      reach,
      metersPerPixel,
      opacity: look.styleOpacity / 100,
    })

  const turnMap = (context: OsdContext, turn: number) => {
    context.translate(middle, middle)
    context.rotate(-turn)
  }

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

    const goToStart = (target: OsdContext) => {
      turnMap(target, turn)
      target.translate(-position.x, -position.y)
    }

    context.save()
    context.clip(shape)

    if (!map) {
      context.fillStyle = translucent(background, opacity)
      context.fill(shape)
    }

    context.save()
    turnMap(context, turn)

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

    context.restore()

    if (hasPath) {
      paintFlown(context, position, time, goToStart)
    }

    if (waypoints) {
      goToStart(context)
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
