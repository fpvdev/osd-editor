import type { OsdContext } from '../../osd/paint'

export const AIRCRAFT = [
  { id: 'dot', label: 'Dot', icon: 'dot' },
  { id: 'plane', label: 'Plane', icon: 'plane' },
  { id: 'quad', label: 'Quadcopter', icon: 'quad' },
] as const

export type AircraftId = (typeof AIRCRAFT)[number]['id']

export interface Point {
  x: number
  y: number
}

export interface TimedPoint extends Point {
  time: number
}

/** Points that are closer to each other look like one. Pixels of the picture. */
export const MIN_STEP = 1.5

/** Leaves out what is too close to the point before it. */
export function thinOut(points: TimedPoint[], step: number) {
  const kept = points.slice(0, 1)

  for (const point of points) {
    const last = kept[kept.length - 1]

    if (Math.hypot(point.x - last.x, point.y - last.y) >= step) {
      kept.push(point)
    }
  }

  return kept
}

/** Pixels of the picture. */
export const SHADOW_EDGE = 2
const DOT_EDGE = 4

export const SHADOW_OPACITY = 0.55
export const SHADOW = `rgb(0 0 0 / ${SHADOW_OPACITY})`

/** The rotor of a quadcopter. The hole goes the other way round. */
const ring = (x: number, y: number) =>
  `M${x} ${y - 7}a7 7 0 1 1 0 14a7 7 0 1 1 0 -14ZM${x} ${y - 5}a5 5 0 1 0 0 10a5 5 0 1 0 0 -10Z`

/** Seen from above around the origin, with the nose up. All parts go clockwise, so they add up. */
export const SHAPES: Record<AircraftId, string> = {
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

const LINE_ENDS = { lineCap: 'round', lineJoin: 'round' } as const

export interface Stroke {
  color: string
  width: number
}

export function stroke(context: OsdContext, line: Path2D, { color, width }: Stroke) {
  Object.assign(context, LINE_ENDS)
  context.strokeStyle = color
  context.lineWidth = width
  context.stroke(line)
}

interface AircraftColors {
  color: string
  /** Around the dot. */
  edge: string
}

export function createAircraftPainter(aircraft: AircraftId, { color, edge }: AircraftColors) {
  const shape = new Path2D(SHAPES[aircraft])
  const edgeWidth = aircraft === 'dot' ? DOT_EDGE : 0

  return (context: OsdContext, { x, y }: Point, heading: number) => {
    context.save()
    context.translate(x, y)
    context.rotate(heading)
    stroke(context, shape, { color: SHADOW, width: edgeWidth + 2 * SHADOW_EDGE })

    if (edgeWidth > 0) {
      stroke(context, shape, { color: edge, width: edgeWidth })
    }

    context.fillStyle = color
    context.fill(shape)
    context.restore()
  }
}

/** Points to where the home is. */
const ARROW = 'M0 -12L10 8L0 3L-10 8Z'

export function paintArrow(context: OsdContext, { x, y }: Point, heading: number, color: string) {
  const arrow = new Path2D(ARROW)

  context.save()
  context.translate(x, y)
  context.rotate(heading)
  stroke(context, arrow, { color: SHADOW, width: 2 * SHADOW_EDGE })
  context.fillStyle = color
  context.fill(arrow)
  context.restore()
}

export function paintHouse(context: OsdContext, { x, y }: Point, color: string) {
  const house = new Path2D(HOUSE)

  context.save()
  context.translate(x, y)
  stroke(context, house, { color: SHADOW, width: 2 * SHADOW_EDGE })
  context.fillStyle = color
  context.fill(house)
  context.restore()
}
