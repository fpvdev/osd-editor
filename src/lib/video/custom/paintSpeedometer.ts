import { clamp } from '../../numbers'
import type { OsdContext } from '../../osd/paint'

import {
  addTick,
  circle,
  GAUGE_FONT,
  GAUGE_RADIUS,
  GAUGE_SIZE,
  paintNumber,
  paintText,
} from './gauge'
import { SHADOW, SHADOW_EDGE, stroke } from './paintMarks'
import { translucent } from './paintStick'
import { createPixelLayer } from './pixelLayer'

export const SPEEDOMETER_STYLES = [
  { id: 'dial', label: 'Dial' },
  { id: 'classic', label: 'Classic' },
  { id: 'arc', label: 'Arc' },
] as const

type SpeedometerStyle = (typeof SPEEDOMETER_STYLES)[number]['id']

export interface SpeedometerLook {
  style: SpeedometerStyle
  /** Of the needle and the arc behind it. */
  color: string
  /** Of the scale and the texts. */
  lines: string
  /** An arc has no background. */
  background: string
  /** Of the background, in percent. */
  opacity: number
  hasValue: boolean
  /** Only an arc can be without it. */
  hasShadow: boolean
}

export interface Speed {
  /** Tells what the speed is measured against. */
  name: string
  unit: string
  /** In the unit, for the needle. */
  speedAt: (time: number) => number
  /** The number in the OSD. */
  shownAt: (time: number) => number
  /** The end of the scale is not lower. */
  highest: number
}

interface Label {
  y: number
  font: number
}

/** The parts of a style. The sizes are from the middle of the instrument. */
interface Design {
  arc?: { radius: number; width: number }
  scale?: { start: number; long: number; short: number; numbers: number; font: number }
  /** Points up. */
  needle?: string
  /** The radius of the cap over the needle. */
  hub?: number
  value: Label
  unit: Label
  /** Where the unit is without the value. */
  loneUnit: number
  name: Label
}

const DESIGNS: Record<SpeedometerStyle, Design> = {
  dial: {
    arc: { radius: GAUGE_RADIUS - 13, width: 10 },
    scale: { start: GAUGE_RADIUS - 26, long: 14, short: 7, numbers: GAUGE_RADIUS - 58, font: 21 },
    needle: 'M-4.5 -66L-1.5 -138H1.5L4.5 -66Z',
    value: { y: -6, font: 58 },
    unit: { y: 36, font: 20 },
    loneUnit: 0,
    name: { y: 96, font: 17 },
  },
  classic: {
    scale: { start: GAUGE_RADIUS - 10, long: 18, short: 10, numbers: GAUGE_RADIUS - 50, font: 25 },
    needle: 'M-5 26L-1.5 -138H1.5L5 26Z',
    hub: 13,
    value: { y: 70, font: 38 },
    unit: { y: 102, font: 19 },
    loneUnit: 78,
    name: { y: -48, font: 17 },
  },
  arc: {
    arc: { radius: GAUGE_RADIUS - 14, width: 20 },
    value: { y: -4, font: 92 },
    unit: { y: 58, font: 28 },
    loneUnit: 0,
    name: { y: 112, font: 22 },
  },
}

/** The scale goes clockwise from the lower left to the lower right. */
const START = (-3 / 4) * Math.PI
const SWEEP = (3 / 2) * Math.PI

const STEPS = [5, 10, 20, 50, 100, 200]
const MAX_STEPS = 8
const MIN_STEPS = 4
const PARTS_OF_STEP = 5

/** Finds round numbers for the scale. */
function scaleFor(highest: number) {
  const step = STEPS.find((size) => highest <= size * MAX_STEPS) ?? STEPS[STEPS.length - 1]
  const count = clamp(Math.ceil(highest / step), MIN_STEPS, MAX_STEPS)

  return { step, count }
}

function arcTo(radius: number, angle: number) {
  const arc = new Path2D()

  // The canvas counts the angles from the right side.
  arc.arc(0, 0, radius, START - Math.PI / 2, angle - Math.PI / 2)

  return arc
}

function centerText(context: OsdContext, weight: number, size: number) {
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = `${weight} ${size}px ${GAUGE_FONT}`
}

/** Draws a speedometer around the origin. */
export function createSpeedometerPainter(look: SpeedometerLook, speed: Speed) {
  const { style, color, lines, background, opacity, hasValue } = look
  const { arc, scale, needle, hub, value, unit, loneUnit, name } = DESIGNS[style]
  const { step, count } = scaleFor(speed.highest)
  const hasFace = style !== 'arc'
  const hasShadow = !hasFace && look.hasShadow
  const needleShape = needle && new Path2D(needle)

  const still = createPixelLayer({
    left: -GAUGE_SIZE / 2,
    top: -GAUGE_SIZE / 2,
    width: GAUGE_SIZE,
    height: GAUGE_SIZE,
  })

  const angleOf = (shown: number) => START + clamp(shown / (step * count), 0, 1) * SWEEP

  const paintFace = (context: OsdContext) => {
    context.fillStyle = translucent(background, opacity)
    context.fill(circle(GAUGE_RADIUS))
  }

  const paintTrack = (context: OsdContext, { radius, width }: NonNullable<Design['arc']>) => {
    const track = arcTo(radius, START + SWEEP)

    if (hasShadow) {
      stroke(context, track, { color: SHADOW, width: width + 2 * SHADOW_EDGE })
    }

    stroke(context, track, { color: translucent(lines, hasFace ? 18 : 35), width })
  }

  const paintScale = (context: OsdContext, sizes: NonNullable<Design['scale']>) => {
    const { start, numbers, font } = sizes
    const long = new Path2D()
    const short = new Path2D()

    context.fillStyle = translucent(lines, 90)
    centerText(context, 600, font)

    for (let i = 0; i <= count * PARTS_OF_STEP; i++) {
      const isLong = i % PARTS_OF_STEP === 0
      const shown = (i / PARTS_OF_STEP) * step
      const angle = angleOf(shown)

      addTick(isLong ? long : short, angle, start, start - (isLong ? sizes.long : sizes.short))

      if (isLong) {
        context.fillText(String(shown), numbers * Math.sin(angle), -numbers * Math.cos(angle))
      }
    }

    stroke(context, short, { color: translucent(lines, 50), width: 2 }, 'butt')
    stroke(context, long, { color: lines, width: 3 }, 'butt')
  }

  const paintStill = (context: OsdContext) => {
    if (hasFace) {
      paintFace(context)
    }

    if (arc) {
      paintTrack(context, arc)
    }

    if (scale) {
      paintScale(context, scale)
    }

    context.fillStyle = hasFace ? translucent(lines, 65) : lines
    centerText(context, 600, name.font)
    paintText(context, speed.name, 0, name.y, hasShadow)
    centerText(context, 500, unit.font)
    paintText(context, speed.unit, 0, hasValue ? unit.y : loneUnit, hasShadow)
  }

  const paintNeedle = (context: OsdContext, shape: Path2D, angle: number) => {
    context.save()
    context.rotate(angle)
    stroke(context, shape, { color: SHADOW, width: 4 })
    context.fillStyle = color
    context.fill(shape)
    context.restore()
  }

  const paintHub = (context: OsdContext, radius: number) => {
    const cap = circle(radius)

    stroke(context, cap, { color: SHADOW, width: 4 })
    context.fillStyle = lines
    context.fill(cap)
  }

  return (context: OsdContext, time: number) => {
    const angle = angleOf(speed.speedAt(time))

    if (still.fit(context)) {
      paintStill(still.context)
    }

    still.drawOn(context)

    if (arc) {
      stroke(context, arcTo(arc.radius, angle), { color, width: arc.width })
    }

    if (hasValue) {
      context.fillStyle = lines
      centerText(context, 600, value.font)
      paintNumber(context, speed.shownAt(time), value.y, hasShadow)
    }

    if (needleShape) {
      paintNeedle(context, needleShape, angle)
    }

    if (hub) {
      paintHub(context, hub)
    }
  }
}
