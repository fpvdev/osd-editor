import type { OsdContext } from '../../osd/paint'

import { SHADOW, SHADOW_EDGE, stroke, type Point } from './paintMarks'
import { translucent } from './paintStick'

export interface PlacedWaypoint extends Point {
  number: number
}

/** Pixels of the picture. */
const RADIUS = 11
const RING = 2
const DOT_RADIUS = 4
const LINE = 2
const DASH = [6, 6]
const FONT = 12

const INSIDE = 'rgb(0 0 0 / 0.7)'
const WAY_OPACITY = 80

/** Next to a number there is only place for a dot. */
function withNumbers(waypoints: PlacedWaypoint[]) {
  const numbered: PlacedWaypoint[] = []

  return waypoints.map((waypoint) => {
    const { x, y } = waypoint
    const hasNumber = numbered.every((other) => Math.hypot(other.x - x, other.y - y) > 2 * RADIUS)

    if (hasNumber) {
      numbered.push(waypoint)
    }

    return { ...waypoint, hasNumber }
  })
}

export function createWaypointPainter(
  waypoints: PlacedWaypoint[],
  color: string,
  isSeen: (point: Point) => boolean = () => true,
) {
  const way = new Path2D()
  const marks = withNumbers(waypoints.filter(isSeen))

  waypoints.slice(1).forEach((next, i) => {
    const waypoint = waypoints[i]

    if (isSeen(waypoint) && isSeen(next)) {
      way.moveTo(waypoint.x, waypoint.y)
      way.lineTo(next.x, next.y)
    }
  })

  return {
    /** A dashed line from one waypoint to the next. */
    paintWay: (context: OsdContext) => {
      context.save()
      context.setLineDash(DASH)
      stroke(context, way, { color: SHADOW, width: LINE + 2 * SHADOW_EDGE })
      stroke(context, way, { color: translucent(color, WAY_OPACITY), width: LINE })
      context.restore()
    },

    /** The numbers stay upright when the picture is turned. */
    paintMarks: (context: OsdContext, turn = 0) => {
      context.save()
      context.font = `600 ${FONT}px system-ui, sans-serif`
      context.textAlign = 'center'
      context.textBaseline = 'middle'

      // The first waypoints are on top.
      for (const { x, y, number, hasNumber } of marks.toReversed()) {
        const mark = new Path2D()

        mark.arc(0, 0, hasNumber ? RADIUS - RING / 2 : DOT_RADIUS, 0, 2 * Math.PI)
        context.save()
        context.translate(x, y)
        context.rotate(turn)
        stroke(context, mark, { color: SHADOW, width: RING + 2 })
        context.fillStyle = hasNumber ? INSIDE : color
        context.fill(mark)

        if (hasNumber) {
          stroke(context, mark, { color, width: RING })
          context.fillStyle = 'white'
          context.fillText(String(number), 0, 1, 2 * (RADIUS - RING))
        }

        context.restore()
      }

      context.restore()
    },
  }
}
