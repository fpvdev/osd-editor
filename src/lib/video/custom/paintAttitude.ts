import type { Horizon } from '../../log/flightLog'
import { clamp } from '../../numbers'
import type { OsdContext } from '../../osd/paint'

import {
  addTick,
  circle,
  GAUGE_FONT,
  GAUGE_RADIUS,
  GAUGE_SIZE,
  paintText,
  strokeLine,
} from './gauge'
import { SHADOW, stroke } from './paintMarks'
import { translucent } from './paintStick'
import { createPixelLayer } from './pixelLayer'

export const ATTITUDE_STYLES = [
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
  { id: 'lines', label: 'Lines' },
] as const

interface Fill {
  color: string
  /** Percent. */
  opacity: number
}

export interface AttitudeLook {
  style: (typeof ATTITUDE_STYLES)[number]['id']
  /** Only lines can be without it. */
  hasShadow: boolean
  /** Of the aircraft in the middle. */
  color: string
  /** Of the horizon and the scales. */
  lines: string
  sky: Fill
  ground: Fill
  /** Of the ring with the scale of the roll, which only the round one has. */
  background: Fill
}

const DEGREE = Math.PI / 180

/** The scale of the roll goes around it. */
const BALL = GAUGE_RADIUS - 26
/** Quadcopters fly with a large pitch, so it shows 45 degrees up and down. */
const PIXELS_PER_DEGREE = BALL / 45
const MAX_PITCH = 90

const PITCH_STEP = 5
const NUMBER_STEP = 10
const LONG_LINE = 34
const SHORT_LINE = 16
const NUMBER_GAP = 7
/** The scale fades out before the pointer of the roll. */
const SCALE_REACH = BALL - 24
const SCALE_FADE = 14
const CORNER = 28
/** Covers the instrument under any angle. */
const REACH = 2 * GAUGE_SIZE

const ROLL_TICKS = [10, 20, 30, 45, 60]
const isLongRoll = (degrees: number) => degrees === 0 || degrees >= 30

/** The wings and the nose. */
const AIRCRAFT = 'M-112 0H-70V13M112 0H70V13'
const POINTER = `M0 ${3 - BALL}L10 ${20 - BALL}H-10Z`

/** Draws the lines and numbers of the pitch around the horizon. */
function paintPitchScale(context: OsdContext, horizon: number, lines: string, hasShadow: boolean) {
  context.save()
  context.font = `600 16px ${GAUGE_FONT}`
  context.textBaseline = 'middle'
  context.fillStyle = lines

  for (let degrees = -MAX_PITCH; degrees <= MAX_PITCH; degrees += PITCH_STEP) {
    const y = horizon - degrees * PIXELS_PER_DEGREE
    const visibility = clamp((SCALE_REACH - Math.abs(y)) / SCALE_FADE, 0, 1)

    if (degrees === 0 || visibility === 0) {
      continue
    }

    const hasNumber = degrees % NUMBER_STEP === 0
    const half = hasNumber ? LONG_LINE : SHORT_LINE

    context.globalAlpha = visibility
    strokeLine(context, new Path2D(`M${-half} ${y}H${half}`), { color: lines, width: 2 }, hasShadow)

    if (hasNumber) {
      const text = String(Math.abs(degrees))

      context.textAlign = 'right'
      paintText(context, text, -half - NUMBER_GAP, y, hasShadow)
      context.textAlign = 'left'
      paintText(context, text, half + NUMBER_GAP, y, hasShadow)
    }
  }

  context.restore()
}

function squareShape() {
  const shape = new Path2D()

  shape.roundRect(-GAUGE_RADIUS, -GAUGE_RADIUS, 2 * GAUGE_RADIUS, 2 * GAUGE_RADIUS, CORNER)

  return shape
}

/** Draws an attitude indicator around the origin. */
export function createAttitudePainter(look: AttitudeLook, { rollAt, pitchAt }: Horizon) {
  const { style, color, lines, sky, ground, background } = look
  const hasFill = style !== 'lines'
  const hasShadow = !hasFill && look.hasShadow
  const view = style === 'square' ? squareShape() : circle(BALL)
  const aircraft = new Path2D(AIRCRAFT)
  const nose = circle(4)
  const pointer = new Path2D(POINTER)

  const rollScale = createPixelLayer({
    left: -GAUGE_SIZE / 2,
    top: -GAUGE_SIZE / 2,
    width: GAUGE_SIZE,
    height: GAUGE_SIZE,
  })

  const paintRing = (context: OsdContext) => {
    const ring = circle(GAUGE_RADIUS)

    ring.addPath(view)
    context.fillStyle = translucent(background.color, background.opacity)
    context.fill(ring, 'evenodd')
  }

  const paintRollScale = (context: OsdContext) => {
    const long = new Path2D()
    const short = new Path2D()

    for (const degrees of [0, ...ROLL_TICKS]) {
      const isLong = isLongRoll(degrees)

      for (const angle of [-degrees * DEGREE, degrees * DEGREE]) {
        addTick(isLong ? long : short, angle, BALL + 4, BALL + (isLong ? 20 : 13))
      }
    }

    strokeLine(context, short, { color: translucent(lines, 80), width: 2 }, hasShadow)
    strokeLine(context, long, { color: lines, width: 3 }, hasShadow)
  }

  const paintFills = (context: OsdContext, horizon: number) => {
    context.fillStyle = translucent(sky.color, sky.opacity)
    context.fillRect(-REACH, horizon - REACH, 2 * REACH, REACH)
    context.fillStyle = translucent(ground.color, ground.opacity)
    context.fillRect(-REACH, horizon, 2 * REACH, REACH)
  }

  const paintView = (context: OsdContext, horizon: number) => {
    const line = new Path2D(`M${-REACH} ${horizon}H${REACH}`)

    if (hasFill) {
      paintFills(context, horizon)
    }

    paintPitchScale(context, horizon, lines, hasShadow)
    strokeLine(context, line, { color: lines, width: 3 }, hasShadow)
    stroke(context, pointer, { color: SHADOW, width: 3 })
    context.fillStyle = lines
    context.fill(pointer)
  }

  return (context: OsdContext, time: number) => {
    const horizon = (pitchAt(time) / DEGREE) * PIXELS_PER_DEGREE

    if (rollScale.fit(context)) {
      if (style === 'round') {
        paintRing(rollScale.context)
      }

      paintRollScale(rollScale.context)
    }

    context.save()
    context.clip(view)
    context.rotate(-rollAt(time))
    paintView(context, horizon)
    context.restore()
    rollScale.drawOn(context)

    stroke(context, aircraft, { color: SHADOW, width: 11 })
    stroke(context, nose, { color: SHADOW, width: 5 })
    stroke(context, aircraft, { color, width: 6 })
    context.fillStyle = color
    context.fill(nose)
  }
}
