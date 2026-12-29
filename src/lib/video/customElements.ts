import type { FlightLog } from '../log/flightLog'
import { clamp } from '../numbers'
import { STRETCH, type Display } from '../osd/display'
import { fitLine } from '../osd/layout'
import type { CheckSetting, ColorSetting, ElementState, OsdModel } from '../osd/model'
import { RADIO_MODES, type RadioMode } from '../osd/sticks'
import type { Changes, Values } from '../values'

import type { Overlay } from './overlay'
import { createStickPainter, STICK_STYLES } from './paintStick'

/** Marks what no firmware knows, so it is kept next to the text of a layout. */
const PREFIX = 'CUSTOM_'

const STICKS = { left: 'CUSTOM_STICK_LEFT', right: 'CUSTOM_STICK_RIGHT' } as const

const LABELS = {
  [STICKS.left]: 'Left stick overlay',
  [STICKS.right]: 'Right stick overlay',
}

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

const SHARED = [SIZE, MODE, ...Object.keys(USUAL_LOOK)]

type Side = keyof typeof STICKS

const SIDES = Object.keys(STICKS) as Side[]
const IDS: ReadonlySet<string> = new Set(Object.values(STICKS))

/** In the pixels of the picture. */
const USUAL_HEIGHT = 216
const USUAL_MODE = 2
/** Rows. */
const MIN_SIZE = 2

const isCustomSetting = (name: string) => name.startsWith(PREFIX)

const sideOf = (id: string) => SIDES.find((side) => STICKS[side] === id)

/** The largest size leaves a place for both sticks. */
const maxSize = ({ visible, columns, cellWidth, cellHeight }: Display) =>
  Math.floor(Math.min(visible.rows, (columns * cellWidth) / cellHeight / 2))

const readColor = (value: number) => `#${value.toString(16).padStart(6, '0')}`
const writeColor = (color: string) => parseInt(color.slice(1), 16)

/** The sticks look the same. Their size is in rows. */
function readLook(values: Values, display: Display) {
  const read = (name: keyof typeof USUAL_LOOK) => values.get(name) ?? USUAL_LOOK[name]
  const usualSize = Math.round(USUAL_HEIGHT / display.cellHeight)
  const rows = clamp(values.get(SIZE) ?? usualSize, MIN_SIZE, maxSize(display))
  const mode = values.get(MODE) ?? USUAL_MODE

  return {
    rows,
    columns: Math.ceil((rows * display.cellHeight) / display.cellWidth - 0.01),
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

/** The last places where a stick is seen as a whole. */
function lastPlace({ rows, columns }: { rows: number; columns: number }, display: Display) {
  const { visible, isStretched } = display

  return {
    x: isStretched
      ? Math.floor((display.columns - columns) / STRETCH)
      : visible.x + visible.columns - columns,
    y: visible.y + visible.rows - rows,
  }
}

/** A new stick goes across from the other one, or next to the middle of the lowest rows. */
function usualPlace(values: Values, side: Side, display: Display) {
  const other = side === 'left' ? 'right' : 'left'
  const size = readLook(values, display)

  if (values.has(`${STICKS[other]}_X`)) {
    const { x, y } = readStick(values, other, display)

    return { x: Math.max(0, lastPlace(size, display).x + display.visible.x - x), y }
  }

  const start = (display.columns - 2 * size.columns - 1) / 2
  const column = side === 'left' ? start : start + size.columns + 1

  return {
    x: Math.round(column / (display.isStretched ? STRETCH : 1)),
    y: lastPlace(size, display).y,
  }
}

/** The place can be from a display with another grid. */
function readStick(values: Values, side: Side, display: Display): ElementState {
  const { visible } = display
  const size = readLook(values, display)
  const read = (name: string, missing: number) => values.get(`${STICKS[side]}_${name}`) ?? missing

  if (!values.has(`${STICKS[side]}_X`)) {
    return { isEnabled: false, ...usualPlace(values, side, display) }
  }

  const fit = (place: number, length: number, from: number, to: number) =>
    from === to ? place : fitLine(place, length, from, to)

  return {
    isEnabled: read('ON', 0) === 1,
    x: fit(read('X', 0), size.columns, read('COLUMNS', visible.columns), visible.columns),
    y: fit(read('Y', 0), size.rows, read('ROWS', visible.rows), visible.rows),
  }
}

function writeStick(side: Side, { isEnabled, x, y }: ElementState, { visible }: Display): Changes {
  const id = STICKS[side]

  return [
    [`${id}_ON`, Number(isEnabled)],
    [`${id}_X`, x],
    [`${id}_Y`, y],
    [`${id}_COLUMNS`, visible.columns],
    [`${id}_ROWS`, visible.rows],
  ]
}

/** Changes the size of both sticks and keeps them on the screen. */
function resize(values: Values, display: Display, rows: number): Changes {
  const size: Changes = [[SIZE, rows]]
  const last = lastPlace(readLook(new Map([...values, ...size]), display), display)

  const moved = SIDES.flatMap((side) => {
    const { isEnabled, x, y } = readStick(values, side, display)
    const place = { isEnabled, x: Math.min(x, last.x), y: Math.min(y, last.y) }

    return isEnabled ? writeStick(side, place, display) : []
  })

  return [...size, ...moved]
}

function resetLook(values: Values): Changes | null {
  const usual = Object.entries(USUAL_LOOK)

  return usual.every(([name, value]) => (values.get(name) ?? value) === value) ? null : usual
}

/** Adds elements that only the video has. */
export function withCustomElements(model: OsdModel, display: Display): OsdModel {
  return {
    ...model,
    labels: { ...model.labels, ...LABELS },
    groups: [{ label: 'Custom', ids: [...IDS] }, ...model.groups],
    background: new Set([...model.background, ...IDS]),
    elements: [...model.elements, ...IDS],
    nameOf: (screen, id) => (IDS.has(id) ? 'Only in the video' : model.nameOf(screen, id)),
    elementOf: (values, screen, id) => {
      const side = sideOf(id)

      return side ? readStick(values, side, display) : model.elementOf(values, screen, id)
    },
    changeElement: (values, screen, id, change) => {
      const side = sideOf(id)

      return side
        ? writeStick(side, { ...readStick(values, side, display), ...change }, display)
        : model.changeElement(values, screen, id, change)
    },
    *drawSamples(values, screen, shown) {
      const { rows, columns } = readLook(values, display)

      yield* model.drawSamples(values, screen, shown)

      yield SIDES.map((side) => {
        const { x, y } = readStick(values, side, display)

        // Any character marks the cells as taken.
        const writes = Array.from({ length: rows }, (_, row) => ({
          x,
          y: y + row,
          page: 0,
          text: '#'.repeat(columns),
        }))

        return { id: STICKS[side], writes }
      })
    },
    custom: {
      ids: IDS,
      isRestyled: (before, values) => SHARED.some((name) => before.get(name) !== values.get(name)),
      settings: (values) => {
        const { rows, mode, opacity, ...look } = readLook(values, display)
        const isCross = look.style === 'cross'

        const background: ColorSetting = {
          part: 'background',
          name: 'Color of the background',
          label: 'Background',
          value: look.background,
          change: (next) => [
            [BACKGROUND, writeColor(next)],
            [OPACITY, opacity || USUAL_LOOK[OPACITY]],
          ],
          opacity: {
            name: 'Opacity of the background',
            label: 'Opacity',
            value: opacity,
            min: 0,
            max: 100,
            change: (percent) => [[OPACITY, percent]],
          },
        }

        const shadow: CheckSetting = {
          name: 'Shadow',
          label: 'Shadow',
          value: look.hasShadow,
          change: (isOn) => [[SHADOW, Number(isOn)]],
        }

        return {
          reset: resetLook(values),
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
          checks: [
            {
              name: 'Trail',
              label: 'Trail',
              value: look.hasTrail,
              change: (isOn) => [[TRAIL, Number(isOn)]],
            },
          ],
          size: {
            name: 'Rows',
            label: 'Size',
            value: rows,
            min: MIN_SIZE,
            max: maxSize(display),
            change: (size) => resize(values, display, size),
          },
          colors: [
            {
              part: 'stick',
              name: 'Color of the stick and its trail',
              label: 'Stick and trail',
              value: look.color,
              change: (next) => [[COLOR, writeColor(next)]],
            },
            {
              part: 'lines',
              name: isCross ? 'Color of the lines' : 'Color of the frame and the lines',
              label: isCross ? 'Lines' : 'Frame and lines',
              value: look.lines,
              change: (next) => [[LINES, writeColor(next)]],
            },
            ...(isCross ? [] : [background]),
          ],
          toggles: isCross ? [shadow] : [],
        }
      },
    },
  }
}

/** What the log has no data for, also among the elements of the video. */
export const missingElements = ({ missing, sticksAt }: FlightLog): ReadonlySet<string> =>
  sticksAt ? missing : new Set([...missing, ...IDS])

/** Draws the elements of the video. */
export function createOverlays(
  values: Values,
  display: Display,
  { sticksAt }: FlightLog,
): Overlay[] {
  if (!sticksAt) {
    return []
  }

  const { rows, columns, mode, ...look } = readLook(values, display)
  const width = columns * display.cellWidth
  const height = rows * display.cellHeight
  const paintStick = createStickPainter(look, height)

  return SIDES.flatMap((side) => {
    const { isEnabled, x, y } = readStick(values, side, display)
    const [vertical, horizontal] = RADIO_MODES[mode][side]

    const positionAt = (time: number) => {
      const sticks = sticksAt(time)

      return { x: sticks[horizontal], y: sticks[vertical] }
    }

    const overlay: Overlay = {
      area: { x: display.isStretched ? Math.floor(x * STRETCH) : x, y, columns, rows },
      paint: (context, time) => {
        context.translate(width / 2, height / 2)
        paintStick(context, positionAt, time)
      },
    }

    return isEnabled ? [overlay] : []
  })
}

/** The settings of the shown custom elements. When all are hidden, there is nothing to save. */
export function customSettings(values: Values): Values {
  const hasShown = SIDES.some((side) => values.get(`${STICKS[side]}_ON`) === 1)

  return new Map(hasShown ? [...values].filter(([name]) => isCustomSetting(name)) : [])
}

export const withoutCustom = (values: Values): Values =>
  new Map([...values].filter(([name]) => !isCustomSetting(name)))
