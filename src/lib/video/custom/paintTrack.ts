import type { FlightPath } from '../../log/flightPath'
import type { Meters } from '../../log/location'
import { indexAt } from '../../log/series'
import type { OsdContext } from '../../osd/paint'

import { translucent } from './paintStick'
import { createPixelLayer } from './pixelLayer'

export const AIRCRAFT = [
  { id: 'dot', label: 'Dot' },
  { id: 'plane', label: 'Plane' },
  { id: 'quad', label: 'Quadcopter' },
] as const

export type AircraftId = (typeof AIRCRAFT)[number]['id']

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

interface Point {
  x: number
  y: number
}

interface TimedPoint extends Point {
  time: number
}

interface Size {
  width: number
  height: number
}

/** Pixels of the picture. The largest aircraft fits into it. */
const PADDING = 26
const CORNER = 16
const LINE = 3
const SHADOW_EDGE = 2
const DOT_EDGE = 4
/** Points that are closer to each other look like one. */
const MIN_STEP = 1.5

/** Meters. A shorter path would only show the errors of the GPS. */
const MIN_SPAN = 60

const SHADOW_OPACITY = 0.55
const SHADOW = `rgb(0 0 0 / ${SHADOW_OPACITY})`
const SHADOW_WIDTH = LINE + 2 * SHADOW_EDGE

/** The rotor of a quadcopter. The hole goes the other way round. */
const ring = (x: number, y: number) =>
  `M${x} ${y - 7}a7 7 0 1 1 0 14a7 7 0 1 1 0 -14ZM${x} ${y - 5}a5 5 0 1 0 0 10a5 5 0 1 0 0 -10Z`

/** Seen from above around the origin, with the nose up. All parts go clockwise, so they add up. */
const SHAPES: Record<AircraftId, string> = {
  dot: 'M0 -9a9 9 0 1 1 0 18a9 9 0 1 1 0 -18Z',
  plane:
    'M0 -19C1.4 -18 2 -15 2 -12.5V-5L19 3.5V6L2 1.7V11.5L6.5 15V17L0 15.5L-6.5 17V15L-2 11.5V1.7L-19 6V3.5L-2 -5V-12.5C-2 -15 -1.4 -18 0 -19Z',
  quad: [
    ...[ring(-11.5, -11.5), ring(11.5, -11.5), ring(11.5, 11.5), ring(-11.5, 11.5)],
    'M-6.5 -8.1L8.1 6.5L6.5 8.1L-8.1 -6.5Z',
    'M6.5 -8.1L8.1 -6.5L-6.5 8.1L-8.1 6.5Z',
    'M0 -9L3.2 -3.5V5.5H-3.2V-3.5Z',
  ].join(''),
}

/** A house around the origin. */
const HOUSE = 'M0 -11L12 0H8V10H-8V0H-12Z'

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

/** Leaves out what is too close to the point before it. */
function thinOut(points: TimedPoint[]) {
  const kept = points.slice(0, 1)

  for (const point of points) {
    const last = kept[kept.length - 1]

    if (Math.hypot(point.x - last.x, point.y - last.y) >= MIN_STEP) {
      kept.push(point)
    }
  }

  return kept
}

function lineThrough(points: Point[]) {
  const line = new Path2D()

  for (const { x, y } of points) {
    line.lineTo(x, y)
  }

  return line
}

const LINE_ENDS = { lineCap: 'round', lineJoin: 'round' } as const

interface Stroke {
  color: string
  width: number
}

function stroke(context: OsdContext, line: Path2D, { color, width }: Stroke) {
  Object.assign(context, LINE_ENDS)
  context.strokeStyle = color
  context.lineWidth = width
  context.stroke(line)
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

function createAircraftPainter({ aircraft, color, rest }: TrackLook) {
  const shape = new Path2D(SHAPES[aircraft])
  const edge = aircraft === 'dot' ? DOT_EDGE : 0

  return (context: OsdContext, { x, y }: Point, heading: number) => {
    context.save()
    context.translate(x, y)
    context.rotate(heading)
    stroke(context, shape, { color: SHADOW, width: edge + 2 * SHADOW_EDGE })

    if (edge > 0) {
      stroke(context, shape, { color: rest, width: edge })
    }

    context.fillStyle = color
    context.fill(shape)
    context.restore()
  }
}

function paintHouse(context: OsdContext, { x, y }: Point, color: string) {
  const house = new Path2D(HOUSE)

  context.save()
  context.translate(x, y)
  stroke(context, house, { color: SHADOW, width: 2 * SHADOW_EDGE })
  context.fillStyle = color
  context.fill(house)
  context.restore()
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
  const points = thinOut(path.points.map((point) => ({ ...place(point), time: point.time })))
  const times = points.map(({ time }) => time)
  const home = path.home && place(path.home)
  const still = createPixelLayer({ left: 0, top: 0, ...size })
  const paintAircraft = createAircraftPainter(look)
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
