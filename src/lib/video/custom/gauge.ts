import type { Display } from '../../osd/display'
import type { NumberSetting } from '../../osd/model'
import type { OsdContext } from '../../osd/paint'
import type { Values } from '../../values'

import { MIN_SIZE, resizeGroup, squareGrid, type CustomGroup } from './customGroup'
import { SHADOW, stroke, type Stroke } from './paintMarks'

/** Round instruments are drawn around the origin with this diameter. */
export const GAUGE_SIZE = 324
/** Leaves a place for the shadow. */
export const GAUGE_RADIUS = GAUGE_SIZE / 2 - 4

export const GAUGE_FONT = 'system-ui, sans-serif'

const maxSize = ({ visible, columns, cellWidth, cellHeight }: Display) =>
  Math.floor(Math.min(visible.rows, (columns * cellWidth) / cellHeight))

export const gaugeGrid = (values: Values, setting: string, display: Display) =>
  squareGrid(values.get(setting), GAUGE_SIZE, maxSize(display), display)

export const gaugeSize = (
  group: CustomGroup,
  values: Values,
  setting: string,
  display: Display,
): NumberSetting => ({
  name: 'Rows',
  label: 'Size',
  value: gaugeGrid(values, setting, display).rows,
  min: MIN_SIZE,
  max: maxSize(display),
  change: (rows) => resizeGroup(group, values, display, [[setting, rows]]),
})

/** Moves the origin to the middle of the instrument. */
export function placeGauge(
  paint: (context: OsdContext, time: number) => void,
  { rows, columns }: { rows: number; columns: number },
  { cellWidth, cellHeight }: Display,
) {
  const side = rows * cellHeight

  return (context: OsdContext, time: number) => {
    context.translate((columns * cellWidth) / 2, side / 2)
    context.scale(side / GAUGE_SIZE, side / GAUGE_SIZE)
    paint(context, time)
  }
}

export function circle(radius: number) {
  const path = new Path2D()

  path.arc(0, 0, radius, 0, 2 * Math.PI)

  return path
}

/** A line along the radius. The angle is clockwise from the top. */
export function addTick(path: Path2D, angle: number, from: number, to: number) {
  path.moveTo(from * Math.sin(angle), -from * Math.cos(angle))
  path.lineTo(to * Math.sin(angle), -to * Math.cos(angle))
}

/** Without a background the texts and lines need a shadow. */
const SHADOW_WIDTH = 4

export function strokeLine(
  context: OsdContext,
  line: Path2D,
  { color, width }: Stroke,
  hasShadow: boolean,
) {
  if (hasShadow) {
    stroke(context, line, { color: SHADOW, width: width + SHADOW_WIDTH }, 'butt')
  }

  stroke(context, line, { color, width }, 'butt')
}

export function paintText(
  context: OsdContext,
  text: string,
  x: number,
  y: number,
  hasShadow: boolean,
) {
  if (hasShadow) {
    context.lineJoin = 'round'
    context.lineWidth = SHADOW_WIDTH
    context.strokeStyle = SHADOW
    context.strokeText(text, x, y)
  }

  context.fillText(text, x, y)
}

/** Digits take the same width, so that a changing number does not shake. */
export function paintNumber(context: OsdContext, value: number, y: number, hasShadow: boolean) {
  const text = String(value)
  const width = context.measureText('0').width

  for (const [i, digit] of [...text].entries()) {
    paintText(context, digit, (i - (text.length - 1) / 2) * width, y, hasShadow)
  }
}
