import { clamp } from '../numbers'
import type { OsdContext } from '../osd/paint'

export const STICK_STYLES = [
  { id: 'square', label: 'Square' },
  { id: 'circle', label: 'Circle' },
  { id: 'cross', label: 'Cross' },
] as const

type StickStyle = (typeof STICK_STYLES)[number]['id']

export interface StickLook {
  style: StickStyle
  /** Shows where the stick has just been. */
  hasTrail: boolean
  /** Only a cross can be without it. */
  hasShadow: boolean
  /** Of the stick and its trail. */
  color: string
  /** Of the frame and the lines inside of it. */
  lines: string
  background: string
  /** Of the background, in percent. A cross has no background. */
  opacity: number
}

/** From -1 to 1, up and to the right is 1. */
export interface StickPosition {
  x: number
  y: number
}

/** The sizes below are for a stick of this size. */
const SIZE = 216
const EDGE = 5
const CORNER = 20
const DOT = 13
/** Keeps the dot inside of the frame. */
const REACH = SIZE / 2 - EDGE - DOT - 6

const SHADOW = 'rgb(0 0 0 / 60%)'

/** Seconds. */
const TRAIL = 1.5
const TRAIL_STEPS = 60
/** Right behind the stick. */
const TRAIL_OPACITY = 0.9

const translucent = (color: string, percent: number) =>
  `color-mix(in srgb, ${color} ${percent}%, transparent)`

function paintFrame(context: OsdContext, { style, lines, background, opacity }: StickLook) {
  const side = SIZE - 2 * EDGE

  context.beginPath()

  if (style === 'circle') {
    context.arc(0, 0, side / 2, 0, 2 * Math.PI)
  } else {
    context.roundRect(-side / 2, -side / 2, side, side, CORNER)
  }

  context.fillStyle = translucent(background, opacity)
  context.fill()

  context.strokeStyle = translucent(lines, 85)
  context.lineWidth = 3
  context.stroke()
}

/** Without a frame the lines have to be seen on any background. */
function paintLines(context: OsdContext, { style, lines, hasShadow }: StickLook) {
  const isAlone = style === 'cross'
  const reach = isAlone ? SIZE / 2 - EDGE : SIZE / 2 - EDGE - 14

  context.beginPath()
  context.moveTo(-reach, 0)
  context.lineTo(reach, 0)
  context.moveTo(0, -reach)
  context.lineTo(0, reach)

  if (isAlone && hasShadow) {
    context.strokeStyle = SHADOW
    context.lineWidth = 7
    context.stroke()
  }

  context.strokeStyle = translucent(lines, isAlone ? 100 : 30)
  context.lineWidth = isAlone ? 3 : 2
  context.stroke()
}

/** Sticks move in a square, and in a round frame its corners come to the edge. */
function placeDot({ x, y }: StickPosition, style: StickStyle) {
  const right = clamp(x, -1, 1)
  const up = clamp(y, -1, 1)
  const isRound = style === 'circle'

  return {
    left: right * (isRound ? Math.sqrt(1 - up ** 2 / 2) : 1) * REACH,
    top: -up * (isRound ? Math.sqrt(1 - right ** 2 / 2) : 1) * REACH,
  }
}

type Place = ReturnType<typeof placeDot>

/** Each part replaces what is under it, so that the colors do not add up where the parts meet. */
function paintParts(context: OsdContext, places: Place[]) {
  const middles = places.slice(1).map(({ left, top }, i) => ({
    left: (left + places[i].left) / 2,
    top: (top + places[i].top) / 2,
  }))

  for (const [i, { left, top }] of middles.slice(1).entries()) {
    const part = (i + 1) / middles.length
    const corner = places[i + 1]

    context.beginPath()
    context.moveTo(middles[i].left, middles[i].top)
    context.quadraticCurveTo(corner.left, corner.top, left, top)
    context.lineWidth = 2 + part * DOT

    context.globalCompositeOperation = 'destination-out'
    context.globalAlpha = 1
    context.stroke()

    context.globalCompositeOperation = 'source-over'
    context.globalAlpha = part * TRAIL_OPACITY
    context.stroke()
  }
}

/** The older parts are thinner and more transparent. They need a canvas without the frame. */
function createTrailPainter(color: string) {
  const canvas = new OffscreenCanvas(1, 1)
  const trail = canvas.getContext('2d')!

  return (context: OsdContext, places: Place[]) => {
    const { a: scaleX, d: scaleY, e: x, f: y } = context.getTransform()
    const left = Math.floor(x - (SIZE / 2) * scaleX)
    const top = Math.floor(y - (SIZE / 2) * scaleY)

    // This clears the canvas too.
    canvas.width = Math.ceil(SIZE * scaleX) + 1
    canvas.height = Math.ceil(SIZE * scaleY) + 1

    // Both have the same pixels, so the trail stays sharp.
    trail.setTransform(scaleX, 0, 0, scaleY, x - left, y - top)
    trail.lineCap = 'round'
    trail.strokeStyle = color
    paintParts(trail, places)

    context.save()
    context.resetTransform()
    context.drawImage(canvas, left, top)
    context.restore()
  }
}

function paintDot(context: OsdContext, { left, top }: Place, color: string, hasEdge: boolean) {
  context.beginPath()
  context.arc(left, top, DOT, 0, 2 * Math.PI)
  context.fillStyle = color
  context.fill()

  if (hasEdge) {
    context.strokeStyle = SHADOW
    context.lineWidth = 3
    context.stroke()
  }
}

/** Draws a stick with its center at the origin. */
export function createStickPainter(look: StickLook, size: number) {
  const { style, hasTrail, hasShadow, color } = look
  const isCross = style === 'cross'
  const paintTrail = createTrailPainter(color)

  return (context: OsdContext, positionAt: (time: number) => StickPosition, time: number) => {
    const placeAt = (moment: number) => placeDot(positionAt(moment), style)

    context.save()
    context.scale(size / SIZE, size / SIZE)

    if (!isCross) {
      paintFrame(context, look)
    }

    paintLines(context, look)

    if (hasTrail) {
      const places = Array.from({ length: TRAIL_STEPS + 1 }, (_, i) =>
        placeAt(time - TRAIL * (1 - i / TRAIL_STEPS)),
      )

      paintTrail(context, places)
    }

    paintDot(context, placeAt(time), color, hasShadow || !isCross)
    context.restore()
  }
}
