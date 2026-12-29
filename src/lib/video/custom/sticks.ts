import { STRETCH, type Display } from '../../osd/display'
import { RADIO_MODES, type RadioMode } from '../../osd/sticks'
import type { Values } from '../../values'

import {
  isPlaced,
  lastPlace,
  MIN_SIZE,
  readElement,
  resizeGroup,
  squareGrid,
  type CustomGroup,
} from './customGroup'
import { createStickPainter, STICK_STYLES } from './paintStick'
import { backgroundSetting, checkSetting, colorSetting, readColor, resetLook } from './settings'

const LEFT = 'CUSTOM_STICK_LEFT'
const RIGHT = 'CUSTOM_STICK_RIGHT'

const SIZE = 'CUSTOM_STICKS_SIZE'
const STYLE = 'CUSTOM_STICKS_STYLE'
const TRAIL = 'CUSTOM_STICKS_TRAIL'
const SHADOW = 'CUSTOM_STICKS_SHADOW'
const COLOR = 'CUSTOM_STICKS_COLOR'
const LINES = 'CUSTOM_STICKS_LINES'
const BACKGROUND = 'CUSTOM_STICKS_BACKGROUND'
const OPACITY = 'CUSTOM_STICKS_OPACITY'
const MODE = 'CUSTOM_STICKS_MODE'

/** What a reset gives back. The size and the mode of the radio stay. */
const USUAL_LOOK = {
  [STYLE]: 0,
  [TRAIL]: 0,
  [SHADOW]: 1,
  [COLOR]: 0x6fdc5a,
  [LINES]: 0xffffff,
  [BACKGROUND]: 0x000000,
  [OPACITY]: 35,
}

/** In the pixels of the picture. */
const USUAL_HEIGHT = 216
const USUAL_MODE = 2

/** The largest size leaves a place for both sticks. */
const maxSize = ({ visible, columns, cellWidth, cellHeight }: Display) =>
  Math.floor(Math.min(visible.rows, (columns * cellWidth) / cellHeight / 2))

const sizeOf = (values: Values, display: Display) =>
  squareGrid(values.get(SIZE), USUAL_HEIGHT, maxSize(display), display)

function readLook(values: Values) {
  const read = (name: keyof typeof USUAL_LOOK) => values.get(name) ?? USUAL_LOOK[name]
  const mode = values.get(MODE) ?? USUAL_MODE

  return {
    style: (STICK_STYLES[read(STYLE)] ?? STICK_STYLES[0]).id,
    hasTrail: read(TRAIL) === 1,
    hasShadow: read(SHADOW) === 1,
    color: readColor(read(COLOR)),
    lines: readColor(read(LINES)),
    background: readColor(read(BACKGROUND)),
    opacity: read(OPACITY),
    mode: (mode in RADIO_MODES ? mode : USUAL_MODE) as RadioMode,
  }
}

export const STICKS: CustomGroup = {
  labels: { [LEFT]: 'Left stick overlay', [RIGHT]: 'Right stick overlay' },
  shared: [SIZE, MODE, ...Object.keys(USUAL_LOOK)],
  sizeOf,

  /** A new stick goes across from the other one, or next to the middle of the lowest rows. */
  usualPlace(values, id, display) {
    const other = id === LEFT ? RIGHT : LEFT
    const size = sizeOf(values, display)
    const last = lastPlace(size, display)

    if (isPlaced(values, other)) {
      const { x, y } = readElement(STICKS, values, other, display)

      return { x: last.x + display.visible.x - x, y }
    }

    const start = (display.columns - 2 * size.columns - 1) / 2
    const column = id === LEFT ? start : start + size.columns + 1

    return { x: Math.round(column / (display.isStretched ? STRETCH : 1)), y: last.y }
  },

  settings(values, display) {
    const { mode, ...look } = readLook(values)
    const isCross = look.style === 'cross'

    const background = backgroundSetting(
      { color: BACKGROUND, opacity: OPACITY },
      { color: look.background, opacity: look.opacity },
    )

    return {
      reset: resetLook(values, USUAL_LOOK),
      choices: [
        {
          name: 'Style',
          label: 'Style',
          options: STICK_STYLES,
          value: look.style,
          change: (id) => [[STYLE, STICK_STYLES.findIndex((option) => option.id === id)]],
        },
        {
          name: 'Mode of the radio',
          label: 'Mode',
          options: Object.keys(RADIO_MODES).map((id) => ({ id, label: `Mode ${id}` })),
          value: String(mode),
          change: (id) => [[MODE, Number(id)]],
        },
      ],
      icons: [],
      checks: [checkSetting(TRAIL, 'Trail', look.hasTrail)],
      size: {
        name: 'Rows',
        label: 'Size',
        value: sizeOf(values, display).rows,
        min: MIN_SIZE,
        max: maxSize(display),
        change: (rows) => resizeGroup(STICKS, values, display, [[SIZE, rows]]),
      },
      colors: [
        colorSetting(COLOR, {
          part: 'dot',
          name: 'Color of the stick and its trail',
          label: 'Stick and trail',
          value: look.color,
        }),
        colorSetting(LINES, {
          part: 'frame',
          name: isCross ? 'Color of the lines' : 'Color of the frame and the lines',
          label: isCross ? 'Lines' : 'Frame and lines',
          value: look.lines,
        }),
        ...(isCross ? [] : [background]),
      ],
      toggles: isCross ? [checkSetting(SHADOW, 'Shadow', look.hasShadow)] : [],
    }
  },

  isInLog: ({ sticksAt }) => sticksAt !== null,

  createPainter(values, id, display, { flight }) {
    const { mode, ...look } = readLook(values)
    const { rows, columns } = sizeOf(values, display)
    const height = rows * display.cellHeight
    const paintStick = createStickPainter(look, height)
    const [vertical, horizontal] = RADIO_MODES[mode][id === LEFT ? 'left' : 'right']

    const positionAt = (time: number) => {
      const sticks = flight.sticksAt!(time)

      return { x: sticks[horizontal], y: sticks[vertical] }
    }

    return {
      paint: (context, time) => {
        context.translate((columns * display.cellWidth) / 2, height / 2)
        paintStick(context, positionAt, time)
      },
    }
  },
}
