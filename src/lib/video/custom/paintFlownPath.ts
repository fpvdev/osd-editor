import type { OsdContext } from '../../osd/paint'

import { SHADOW, SHADOW_EDGE, stroke, type Point, type TimedPoint } from './paintMarks'
import { createPixelLayer } from './pixelLayer'

/** Pixels of the picture. */
const LINE = 3

/** How many points are looked at together. */
const CHUNK = 32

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
    const flown = chunks.filter(({ part }) => part[0].time <= time)
    const last = flown.at(-1)

    const near = flown.filter(
      (chunk) =>
        chunk === last ||
        (chunk.left < x + reach &&
          chunk.right > x - reach &&
          chunk.top < y + reach &&
          chunk.bottom > y - reach),
    )

    return near.map((chunk) => {
      const line = new Path2D()

      for (const point of chunk.part) {
        if (point.time <= time) {
          line.lineTo(point.x, point.y)
        }
      }

      if (chunk === last) {
        line.lineTo(x, y)
      }

      return line
    })
  }
}

interface FlownPathOptions {
  points: TimedPoint[]
  /** Pixels from the aircraft to the furthest point that is shown. */
  reach: number
  /** Pixels of the picture. */
  side: number
  color: string
  /** Of a place where the aircraft was once, in percent. */
  opacity: number
}

/** Draws the flown path on a map. It is less translucent where the aircraft was several times. */
export function createFlownPathPainter(options: FlownPathOptions) {
  const { points, reach, side, color, opacity } = options
  const nearPath = createNearPath(points, reach)
  const area = { left: 0, top: 0, width: side, height: side }
  const lines = createPixelLayer(area)
  const edges = createPixelLayer(area)
  const once = `rgb(0 0 0 / ${opacity}%)`

  /** The start of the path becomes the origin of the context that is given to goToStart. */
  return (
    context: OsdContext,
    position: Point,
    time: number,
    goToStart: (context: OsdContext) => void,
  ) => {
    const parts = nearPath(position, time)
    const whole = new Path2D()

    for (const part of parts) {
      whole.addPath(part)
    }

    for (const layer of [lines, edges]) {
      if (!layer.fit(context)) {
        layer.clear()
      }

      layer.context.save()
      goToStart(layer.context)
    }

    // The opacities add up. The color comes later, as it would change with them.
    lines.context.globalCompositeOperation = 'lighter'

    for (const part of parts) {
      stroke(lines.context, part, { color: once, width: LINE }, 'butt')
    }

    lines.context.restore()
    lines.context.save()
    lines.context.globalCompositeOperation = 'source-in'
    lines.context.fillStyle = color
    lines.context.fillRect(0, 0, side, side)
    lines.context.restore()

    // The shadow would be seen through the line, so it is only around it.
    stroke(edges.context, whole, { color: SHADOW, width: LINE + 2 * SHADOW_EDGE })
    edges.context.globalCompositeOperation = 'destination-out'
    stroke(edges.context, whole, { color: 'black', width: LINE })
    edges.context.restore()

    context.globalAlpha = opacity / 100
    edges.drawOn(context)
    context.globalAlpha = 1
    lines.drawOn(context)
  }
}
