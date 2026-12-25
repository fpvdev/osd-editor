import {
  createMemory,
  drawScreen,
  ELEMENT_IDS,
  type ElementId,
  type Memory,
  type Write,
} from './draw'
import { chargedVoltage, SCENES, sensorsAt, widestSensors } from './flight'
import { type Area, type Display, type Grid } from './goggles'
import { elementOf, param, paramNames, type Params } from './params'
import type { Sensors } from './sensors'

export interface Cell {
  id: ElementId
  /** Index in the font. */
  glyph: number
}

type Drawn = { id: ElementId; writes: Write[] }[]

const GLYPHS_PER_PAGE = 256
const SPACE = 0x20
const LINE = 0x100

const contains = (area: Area, x: number, y: number) =>
  x >= area.x && x < area.x + area.columns && y >= area.y && y < area.y + area.rows

/** From scalerX of hdzero-goggle. */
const STRETCH = 427 / 256
const stretch = (x: number) => Math.floor(x * STRETCH)

function* written({ writes }: Drawn[number]) {
  for (const { x, y, page, text } of writes) {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i)

      yield { x: x + i, y, start: x, glyph: page * GLYPHS_PER_PAGE + code, isBlank: code === SPACE }
    }
  }
}

/** Returns the glyphs by their position on the display, which is y * columns + x. */
export function placeGlyphs(drawn: Drawn, display: Display) {
  const { columns, visible, isStretched } = display
  const sent = new Map<number, Cell>()
  const starts = new Set<number>()

  for (const element of drawn) {
    for (const { x, y, start, glyph } of written(element)) {
      if (!contains(visible, x, y)) {
        continue
      }

      sent.set(y * LINE + x, { id: element.id, glyph })
      starts.add(y * LINE + start)
    }
  }

  const placed = new Map<number, Cell>()

  if (!isStretched) {
    for (const [position, cell] of sent) {
      placed.set(Math.floor(position / LINE) * columns + (position % LINE), cell)
    }

    return placed
  }

  for (let y = 0; y < visible.rows; y++) {
    let next = 0

    for (let x = 0; x < visible.columns; x++) {
      if (starts.has(y * LINE + x)) {
        next = stretch(x)
      }

      const cell = sent.get(y * LINE + x)

      if (cell && next < columns) {
        placed.set(y * columns + next, cell)
      }

      next++
    }
  }

  return placed
}

export interface Measure {
  /** All cells the element can take, in the coordinates of the flight controller. */
  area: Area
  /** The same on the display. Null when nothing of it is visible. */
  shown: Area | null
  isCut: boolean
  /** Takes the place of these elements, or loses it to them. */
  overlaps: Set<ElementId>
}

const SAMPLES = Array.from({ length: 16 }, (_, i) => i * 4.3)
/** Changes all the time and is meant to be behind other elements. */
const BACKGROUND: ElementId[] = ['HORIZON']

/** ArduPilot keeps positions in a byte, so the ones before the first cell become large. */
const signed = (position: number) => (position > 127 ? position - 256 : position)

class Bounds {
  private left = Infinity
  private top = Infinity
  private right = -Infinity
  private bottom = -Infinity

  add(x: number, y: number) {
    this.left = Math.min(this.left, x)
    this.top = Math.min(this.top, y)
    this.right = Math.max(this.right, x)
    this.bottom = Math.max(this.bottom, y)
  }

  get area(): Area | null {
    if (this.left === Infinity) {
      return null
    }

    return {
      x: this.left,
      y: this.top,
      columns: this.right - this.left + 1,
      rows: this.bottom - this.top + 1,
    }
  }
}

export const startMemory = ({ current }: Sensors, params: Params): Memory => ({
  ...createMemory(),
  averageCurrent: current,
  maxBatteryVoltage: chargedVoltage(params),
})

/** Finds all cells that the enabled elements can take, whatever they show at the moment. */
export function measureScreen(params: Params, screen: number, display: Display) {
  const found = new Map(
    ELEMENT_IDS.filter((id) => elementOf(params, screen, id).isEnabled).map((id) => [
      id,
      { cells: new Set<number>(), bounds: new Bounds(), shown: new Bounds(), isCut: false },
    ]),
  )

  const add = (sensors: Sensors, memory: Memory) => {
    for (const element of drawScreen(params, screen, sensors, memory, false)) {
      const measure = found.get(element.id)!

      for (const { x, y, isBlank } of written(element)) {
        measure.cells.add(y * LINE + x)

        if (isBlank) {
          continue
        }

        measure.bounds.add(signed(x), signed(y))

        if (!contains(display.visible, x, y)) {
          measure.isCut = true
        }
      }

      for (const position of placeGlyphs([element], display).keys()) {
        measure.shown.add(position % display.columns, Math.floor(position / display.columns))
      }
    }
  }

  for (const sensors of widestSensors(params)) {
    add(sensors, startMemory(sensors, params))
  }

  for (const { id } of SCENES) {
    const memory = startMemory(sensorsAt(0, id, params), params)

    for (const time of SAMPLES) {
      add(sensorsAt(time, id, params), memory)
    }
  }

  const solid = [...found].filter(([id]) => !BACKGROUND.includes(id))

  return new Map(
    [...found].map(([id, { cells, bounds, shown, isCut }]): [ElementId, Measure] => {
      const { x, y } = elementOf(params, screen, id)
      const area = bounds.area ?? { x, y, columns: 1, rows: 1 }
      const others = BACKGROUND.includes(id) ? [] : solid.filter(([other]) => other !== id)

      const overlaps = others.filter(([, other]) =>
        [...cells].some((cell) => other.cells.has(cell)),
      )

      return [
        id,
        { area, shown: shown.area, isCut, overlaps: new Set(overlaps.map(([other]) => other)) },
      ]
    }),
  )
}

export type Measures = ReturnType<typeof measureScreen>

const positionNames = (screen: number, id: string) =>
  [`OSD${screen}_${id}_X`, `OSD${screen}_${id}_Y`] as const

/** The largest position that ArduPilot takes. */
export const MAX_COLUMN = 59
export const MAX_ROW = 21

/** Keeps at least one cell of an element on the screen, so that it can be taken back. */
function limitStep(
  step: number,
  position: number,
  [areaStart, areaSize]: [number, number],
  [screenStart, screenSize]: [number, number],
  max: number,
) {
  const back = Math.min(position, areaStart + areaSize - 1 - screenStart)
  const forward = Math.min(max - position, screenStart + screenSize - 1 - areaStart)

  return Math.max(Math.min(0, -back), Math.min(Math.max(0, forward), step))
}

export function moveElements(
  params: Params,
  screen: number,
  ids: Iterable<ElementId>,
  measures: Measures,
  { visible }: Display,
  [stepX, stepY]: [number, number],
): [string, number][] {
  const items = [...ids].flatMap((id) => {
    const area = measures.get(id)?.area

    return area ? [{ ...elementOf(params, screen, id), id, area }] : []
  })

  const moveX = items.reduce(
    (step, { x, area }) =>
      limitStep(step, x, [area.x, area.columns], [visible.x, visible.columns], MAX_COLUMN),
    stepX,
  )

  const moveY = items.reduce(
    (step, { y, area }) =>
      limitStep(step, y, [area.y, area.rows], [visible.y, visible.rows], MAX_ROW),
    stepY,
  )

  return items.flatMap(({ id, x, y }): [string, number][] => {
    const [nameX, nameY] = positionNames(screen, id)

    return [
      [nameX, x + moveX],
      [nameY, y + moveY],
    ]
  })
}

export type Axis = 'x' | 'y'
export type Edge = 'start' | 'center' | 'end'

/** One element is aligned with the screen, and several ones with each other. */
export function alignElements(
  params: Params,
  screen: number,
  ids: Iterable<ElementId>,
  measures: Measures,
  { columns, visible, isStretched }: Display,
  axis: Axis,
  edge: Edge,
): [string, number][] {
  const size = axis === 'x' ? 'columns' : 'rows'

  const items = [...ids].flatMap((id) => {
    const area = measures.get(id)?.area

    return area ? [{ id, position: elementOf(params, screen, id)[axis], area }] : []
  })

  const isSingle = items.length === 1
  const areas = isSingle ? [visible] : items.map(({ area }) => area)
  const start = Math.min(...areas.map((area) => area[axis]))
  const end = Math.max(...areas.map((area) => area[axis] + area[size]))

  const target = (length: number) => {
    if (edge === 'start') {
      return start
    }

    if (edge === 'end') {
      return end - length
    }

    if (isSingle && isStretched && axis === 'x') {
      return Math.round((columns - length) / 2 / STRETCH)
    }

    return Math.round((start + end - length) / 2)
  }

  const max = axis === 'x' ? MAX_COLUMN : MAX_ROW

  return items.map(({ id, position, area }): [string, number] => {
    const moved = position + target(area[size]) - area[axis]

    return [positionNames(screen, id)[axis === 'x' ? 0 : 1], Math.max(0, Math.min(max, moved))]
  })
}

const isApart = (a: Area, b: Area) =>
  a.x + a.columns <= b.x || b.x + b.columns <= a.x || a.y + a.rows <= b.y || b.y + b.rows <= a.y

/** Enables an element. It moves to the nearest free place when something is in its way. */
export function enableElement(
  params: Params,
  screen: number,
  id: ElementId,
  display: Display,
): [string, number][] {
  const enabled: [string, number] = [`OSD${screen}_${id}_EN`, 1]
  const measures = measureScreen(new Map([...params, enabled]), screen, display)
  const { area, isCut, overlaps } = measures.get(id)!

  if ((!isCut && overlaps.size === 0) || BACKGROUND.includes(id)) {
    return [enabled]
  }

  const { x, y } = elementOf(params, screen, id)
  const { visible } = display
  const others = [...measures].filter(([other]) => other !== id && !BACKGROUND.includes(other))
  const places: { x: number; y: number; distance: number }[] = []

  for (let top = visible.y; top <= visible.y + visible.rows - area.rows; top++) {
    for (let left = visible.x; left <= visible.x + visible.columns - area.columns; left++) {
      const place = { ...area, x: left, y: top }
      const isValid = x + left - area.x >= 0 && y + top - area.y >= 0

      if (!isValid || !others.every(([, other]) => isApart(place, other.area))) {
        continue
      }

      // A row is higher than a column is wide.
      const distance = Math.hypot(left - area.x, (top - area.y) * 1.5)

      places.push({ x: x + left - area.x, y: y + top - area.y, distance })
    }
  }

  if (places.length === 0) {
    return [enabled]
  }

  const nearest = places.reduce((best, place) => (place.distance < best.distance ? place : best))
  const [nameX, nameY] = positionNames(screen, id)

  return [enabled, [nameX, nearest.x], [nameY, nearest.y]]
}

/** The outer thirds keep the distance to their edge, and the middle one stays in the middle. */
function fitLine(start: number, size: number, from: number, to: number) {
  const center = start + size / 2
  let shift = (to - from) / 2

  if (center < from / 3) {
    shift = 0
  } else if (center > (from * 2) / 3) {
    shift = to - from
  }

  return Math.max(0, Math.min(to - size, start + Math.round(shift)))
}

/** Moves the elements of a layout that was made for a grid of another size. */
export function fitScreen(
  params: Params,
  screen: number,
  from: Grid,
  to: Grid,
): [string, number][] {
  const everything: Display = {
    ...{ columns: LINE, rows: LINE, left: 0, top: 0, cellWidth: 1, cellHeight: 1 },
    visible: { x: 0, y: 0, columns: LINE, rows: LINE },
  }

  return [...measureScreen(params, screen, everything)].flatMap(
    ([id, { area }]): [string, number][] => {
      const { x, y } = elementOf(params, screen, id)
      const [nameX, nameY] = positionNames(screen, id)

      return [
        [nameX, Math.max(0, x + fitLine(area.x, area.columns, from.columns, to.columns) - area.x)],
        [nameY, Math.max(0, y + fitLine(area.y, area.rows, from.rows, to.rows) - area.y)],
      ]
    },
  )
}

/** Copies everything but the parameters that choose when the screen is shown. */
export const copyScreen = (params: Params, from: number, to: number): [string, number][] =>
  paramNames()
    .filter((name) => name.startsWith(`OSD${from}_`) && !/_(ENABLE|CHAN_MIN|CHAN_MAX)$/.test(name))
    .filter((name) => params.has(name))
    .map((name) => [name.replace(`OSD${from}_`, `OSD${to}_`), param(params, name)])

/** Not in the usual builds of ArduPilot. */
const CUSTOM_ELEMENTS: ElementId[] = ['FLAP', 'RC_PWR', 'RSSIDBM', 'RC_SNR', 'RC_ANT', 'RC_LQ']
const CUSTOM_SETTINGS = ['OSD_W_LQ', 'OSD_W_SNR', 'OSD_W_STALL']

const usualElements = ELEMENT_IDS.filter((id) => !CUSTOM_ELEMENTS.includes(id))

/** The elements that the firmware of the file has. */
export function availableElements(params: Params): ElementId[] {
  const elements = ELEMENT_IDS.filter((id) =>
    [1, 2, 3, 4].some((screen) => params.has(`OSD${screen}_${id}_EN`)),
  )

  return elements.length > 0 ? elements : usualElements
}

/** A parameter file with the defaults of ArduPilot, moved to a grid for HD goggles. */
export function createSource(grid: Grid, resolution: number): string {
  const initial = new Map<string, number>()

  for (const name of paramNames()) {
    const element = /^OSD1_(\w+)_(?:EN|X|Y)$/.exec(name)?.[1]

    if (element && !(usualElements as string[]).includes(element)) {
      continue
    }

    if (!element && !/^OSD(1)?_/.test(name)) {
      continue
    }

    if (!CUSTOM_SETTINGS.includes(name)) {
      initial.set(name, param(new Map(), name))
    }
  }

  initial.set('OSD_TYPE', 5)

  for (const [name, value] of fitScreen(initial, 1, { columns: 30, rows: 16 }, grid)) {
    initial.set(name, value)
  }

  initial.set('OSD1_TXT_RES', resolution)

  return [...initial].map(([name, value]) => `${name},${value}\n`).join('')
}
