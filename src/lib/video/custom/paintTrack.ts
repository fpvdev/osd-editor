import type { FlightPath } from '../../log/flightPath'
import type { Meters } from '../../log/location'
import { indexAt } from '../../log/series'
import type { OsdContext } from '../../osd/paint'

import {
  createAircraftPainter,
  MIN_STEP,
  paintHouse,
  SHADOW,
  SHADOW_EDGE,
  SHADOW_OPACITY,
  stroke,
  type AircraftId,
  type Point,
  thinOut,
  type Stroke,
  type TimedPoint,
} from './paintMarks'
import { translucent } from './paintStick'
import { createPixelLayer } from './pixelLayer'

export interface TrackLook {
  aircraft: AircraftId
  /** Of the aircraft. */
  color: string
  /** Of the flown path. */
  flown: string
  /** Of the home and the path ahead. */
  rest: string
  /** Of the path ahead, in percent. */
  restOpacity: number
  background: string
  /** Of the background, in percent. */
  opacity: number
  hasShadow: boolean
}

interface Size {
  width: number
  height: number
}

/** Pixels of the picture. The largest aircraft fits into it. */
const PADDING = 26
const CORNER = 16
const LINE = 3

/** Meters. A shorter path would only show the errors of the GPS. */
const MIN_SPAN = 60

const SHADOW_WIDTH = LINE + 2 * SHADOW_EDGE

/** Finds how the whole path fits into the picture. North is up. */
function fitPath({ points, home }: FlightPath, { width, height }: Size) {
  const all = home ? [...points, home] : points

  const range = (values: number[]) => {
    const min = values.reduce((a, b) => Math.min(a, b))
    const max = values.reduce((a, b) => Math.max(a, b))

    return { middle: (min + max) / 2, span: Math.max(max - min, MIN_SPAN) }
  }

  const north = range(all.map((point) => point.north))
  const east = range(all.map((point) => point.east))

  const scale = Math.min((width - 2 * PADDING) / east.span, (height - 2 * PADDING) / north.span)

  return (point: Meters): Point => ({
    x: width / 2 + (point.east - east.middle) * scale,
    y: height / 2 - (point.north - north.middle) * scale,
  })
}

function lineThrough(points: Point[]) {
  const line = new Path2D()

  for (const { x, y } of points) {
    line.lineTo(x, y)
  }

  return line
}

/** Long paths take time to draw, so only what is new is added to the line. */
function createGrowingLine(points: TimedPoint[], size: Size, style: Stroke) {
  const times = points.map(({ time }) => time)
  const layer = createPixelLayer({ left: 0, top: 0, ...size })
  let drawn = 0

  return (context: OsdContext, time: number) => {
    const reached = Math.max(0, indexAt(times, time))

    if (layer.fit(context) || reached < drawn) {
      layer.clear()
      drawn = 0
    }

    if (reached > drawn) {
      stroke(layer.context, lineThrough(points.slice(drawn, reached + 1)), style)
      drawn = reached
    }

    layer.drawOn(context)
  }
}

/** Draws the path of a flight from the corner of its area. */
export function createTrackPainter(
  look: TrackLook,
  size: Size,
  path: FlightPath,
  /** Radians from north. */
  headingAt: (time: number) => number,
) {
  const { flown, rest, restOpacity, background, opacity, hasShadow } = look
  const place = fitPath(path, size)
  const placed = path.points.map((point) => ({ ...place(point), time: point.time }))
  const points = thinOut(placed, MIN_STEP)
  const times = points.map(({ time }) => time)
  const home = path.home && place(path.home)
  const still = createPixelLayer({ left: 0, top: 0, ...size })
  const paintAircraft = createAircraftPainter(look.aircraft, { color: look.color, edge: rest })
  const paintFlown = createGrowingLine(points, size, { color: flown, width: LINE })
  // The parts of a translucent line would add up where they meet.
  const paintFlownShadow = createGrowingLine(points, size, { color: 'black', width: SHADOW_WIDTH })

  const paintStill = (context: OsdContext) => {
    context.fillStyle = translucent(background, opacity)
    context.beginPath()
    context.roundRect(0, 0, size.width, size.height, CORNER)
    context.fill()

    if (restOpacity > 0) {
      const whole = lineThrough(points)

      if (hasShadow) {
        stroke(context, whole, { color: SHADOW, width: SHADOW_WIDTH })
      }

      stroke(context, whole, { color: translucent(rest, restOpacity), width: LINE })
    }
  }

  return (context: OsdContext, time: number) => {
    const position = place(path.pointAt(time))
    const last = points[Math.max(0, indexAt(times, time))]

    if (still.fit(context)) {
      paintStill(still.context)
    }

    still.drawOn(context)

    if (hasShadow && restOpacity === 0) {
      context.globalAlpha = SHADOW_OPACITY
      paintFlownShadow(context, time)
      context.globalAlpha = 1
    }

    paintFlown(context, time)
    stroke(context, lineThrough([last, position]), { color: flown, width: LINE })

    if (home) {
      paintHouse(context, home, rest)
    }

    paintAircraft(context, position, headingAt(time))
  }
}
