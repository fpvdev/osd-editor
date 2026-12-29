import { clamp } from '../numbers'
import type { Changes, Values } from '../values'

import {
  contains,
  LINE,
  placeGlyphs,
  STRETCH,
  writtenGlyphs,
  type Area,
  type Display,
  type DrawnElement,
  type Grid,
} from './display'
import { GRIDS, type ElementModel, type Places } from './model'

/** What is edited and how the goggles show it. */
export interface LayoutScreen<Model extends ElementModel = ElementModel> {
  model: Model
  values: Values
  screen: number
  display: Display
  /** Elements that are never drawn, as there is no data for them. */
  missing?: ReadonlySet<string>
}

export interface Measure {
  /** All cells the element can take, in the coordinates of the flight controller. */
  area: Area
  /** The same on the display. Null when nothing of it is visible. Only custom ones go beyond it. */
  shown: Area | null
  isCut: boolean
  /** It is on, but there is nothing to show. */
  isEmpty: boolean
  /** Takes the place of these elements, or loses it to them. */
  overlaps: Set<string>
}

/** Firmwares keep positions in a byte, so the ones before the first cell become large. */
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

const startMeasure = () => ({
  cells: new Set<number>(),
  bounds: new Bounds(),
  shown: new Bounds(),
  isCut: false,
})

function addDrawing(
  measure: ReturnType<typeof startMeasure>,
  element: DrawnElement,
  display: Display,
) {
  for (const { x, y, isBlank } of writtenGlyphs(element)) {
    measure.cells.add(y * LINE + x)

    if (isBlank) {
      continue
    }

    measure.bounds.add(signed(x), signed(y))
    measure.isCut ||= !contains(display.visible, x, y)
  }

  for (const position of placeGlyphs([element], display).keys()) {
    measure.shown.add(position % display.columns, Math.floor(position / display.columns))
  }
}

/** Finds all cells that the enabled elements can take, whatever they show at the moment. */
export function measureScreen({ model, values, screen, display, missing }: LayoutScreen) {
  const { background, fixed, elements, elementOf } = model

  const found = new Map(
    elements
      .filter((id) => elementOf(values, screen, id).isEnabled && !missing?.has(id))
      .map((id) => [id, startMeasure()]),
  )

  for (const drawn of model.drawSamples(values, screen, display)) {
    for (const element of drawn) {
      const measure = found.get(element.id)

      if (measure) {
        addDrawing(measure, element, display)
      }
    }
  }

  const solid = [...found].filter(([id]) => !background.has(id))

  return new Map(
    [...found].map(([id, { cells, bounds, shown, isCut }]): [string, Measure] => {
      const { x, y } = elementOf(values, screen, id)
      const custom = customOf(model, id)
      const isEmpty = bounds.area === null
      const cell = { x, y, columns: 1, rows: 1 }
      const isCellShown = isEmpty && !fixed.has(id) && contains(display.visible, x, y)
      const others = background.has(id) ? [] : solid.filter(([other]) => other !== id)

      const overlaps = others.filter(([, other]) =>
        [...cells].some((position) => other.cells.has(position)),
      )

      return [
        id,
        {
          area: bounds.area ?? cell,
          shown: custom?.areaOf(values, id) ?? (isCellShown ? cell : shown.area),
          isCut: isCut && !custom,
          isEmpty,
          overlaps: new Set(overlaps.map(([other]) => other)),
        },
      ]
    }),
  )
}

export type Measures = ReturnType<typeof measureScreen>

/** The custom elements that share their settings with this one. */
export const customOf = ({ custom }: ElementModel, id: string) =>
  custom?.find(({ ids }) => ids.has(id))

export const placesOf = (model: ElementModel, values: Values, id: string): Places =>
  customOf(model, id)?.placesOf(values) ?? {
    first: { x: 0, y: 0 },
    last: { x: model.maxColumn, y: model.maxRow },
  }

/** Keeps at least one cell of an element on the screen, so that it can be taken back. */
function limitStep(
  step: number,
  position: number,
  [areaStart, areaSize]: [number, number],
  [screenStart, screenSize]: [number, number],
  [first, last]: [number, number],
) {
  const back = Math.min(position - first, areaStart + areaSize - 1 - screenStart)
  const forward = Math.min(last - position, screenStart + screenSize - 1 - areaStart)

  return Math.max(Math.min(0, -back), Math.min(Math.max(0, forward), step))
}

/** The elements that can be moved, with the place that they take now. */
function movable(
  { model, values, screen }: LayoutScreen,
  ids: Iterable<string>,
  measures: Measures,
) {
  return [...ids].flatMap((id) => {
    const area = measures.get(id)?.area

    return area && !model.fixed.has(id)
      ? [{ ...model.elementOf(values, screen, id), id, area, places: placesOf(model, values, id) }]
      : []
  })
}

export function moveElements(
  target: LayoutScreen,
  ids: Iterable<string>,
  measures: Measures,
  [stepX, stepY]: [number, number],
): Changes {
  const { model, values, screen } = target
  const { visible } = target.display
  const items = movable(target, ids, measures)

  const moveX = items.reduce(
    (step, { x, area, places: { first, last } }) =>
      limitStep(step, x, [area.x, area.columns], [visible.x, visible.columns], [first.x, last.x]),
    stepX,
  )

  const moveY = items.reduce(
    (step, { y, area, places: { first, last } }) =>
      limitStep(step, y, [area.y, area.rows], [visible.y, visible.rows], [first.y, last.y]),
    stepY,
  )

  return items.flatMap(({ id, x, y }) =>
    model.changeElement(values, screen, id, { x: x + moveX, y: y + moveY }),
  )
}

export type Axis = 'x' | 'y'
export type Edge = 'start' | 'center' | 'end'

/** One element is aligned with the screen, and several ones with each other. */
export function alignElements(
  target: LayoutScreen,
  ids: Iterable<string>,
  measures: Measures,
  axis: Axis,
  edge: Edge,
): Changes {
  const { model, values, screen } = target
  const { columns, visible, isStretched } = target.display
  const size = axis === 'x' ? 'columns' : 'rows'
  const items = movable(target, ids, measures)

  const isSingle = items.length === 1
  const areas = isSingle ? [visible] : items.map(({ area }) => area)
  const start = Math.min(...areas.map((area) => area[axis]))
  const end = Math.max(...areas.map((area) => area[axis] + area[size]))

  const place = (length: number) => {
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

  return items.flatMap(({ id, area, places, ...element }) => {
    const moved = element[axis] + place(area[size]) - area[axis]

    return model.changeElement(values, screen, id, {
      [axis]: clamp(moved, places.first[axis], places.last[axis]),
    })
  })
}

const isApart = (a: Area, b: Area) =>
  a.x + a.columns <= b.x || b.x + b.columns <= a.x || a.y + a.rows <= b.y || b.y + b.rows <= a.y

/** Custom elements may cover the others, but new elements still look for a free place. */
const withCustomInTheWay = (model: ElementModel): ElementModel => ({
  ...model,
  background: new Set([...model.background].filter((id) => !customOf(model, id))),
})

/** The shown elements of the screen that were hidden, in another place or with another look. */
export function changedElements({ model, values, screen }: LayoutScreen, before: Values) {
  const isChanged = (id: string) => {
    const from = model.elementOf(before, screen, id)
    const to = model.elementOf(values, screen, id)

    return (
      !from.isEnabled ||
      from.x !== to.x ||
      from.y !== to.y ||
      from.look !== to.look ||
      customOf(model, id)?.isRestyled(before, values)
    )
  }

  return model.elements.filter(
    (id) => model.elementOf(values, screen, id).isEnabled && isChanged(id),
  )
}

/** Enables an element. It moves to the nearest free place when something is in its way. */
export function enableElement(target: LayoutScreen, id: string): Changes {
  const { values, screen, display } = target
  const model = withCustomInTheWay(target.model)
  const enabled = model.changeElement(values, screen, id, { isEnabled: true })
  const isShared =
    model.hasSharedPositions &&
    model.screens.some((other) => model.elementOf(values, other.id, id).isEnabled)

  const isPlaced = isShared || model.background.has(id) || model.fixed.has(id)

  if (isPlaced) {
    return enabled
  }

  const measures = measureScreen({ ...target, model, values: new Map([...values, ...enabled]) })
  const { area, isCut, overlaps } = measures.get(id)!

  if (!isCut && overlaps.size === 0) {
    return enabled
  }

  const { x, y } = model.elementOf(values, screen, id)
  const { visible } = display

  const others = [...measures].filter(([other]) => other !== id && !model.background.has(other))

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
    return enabled
  }

  const nearest = places.reduce((best, place) => (place.distance < best.distance ? place : best))

  return model.changeElement(values, screen, id, { isEnabled: true, x: nearest.x, y: nearest.y })
}

/**
 * The outer thirds keep the distance to their edge, and the middle one stays in the middle. The
 * element can get another size.
 */
export function moveLine(start: number, size: number, from: number, to: number, nextSize = size) {
  const center = start + size / 2
  const change = to - from + size - nextSize
  let shift = change / 2

  if (center < from / 3) {
    shift = 0
  } else if (center > (from * 2) / 3) {
    shift = change
  }

  return start + Math.round(shift)
}

/** The same, but the element stays on the screen. */
export const fitLine = (start: number, size: number, from: number, to: number, nextSize = size) =>
  Math.max(0, Math.min(to - nextSize, moveLine(start, size, from, to, nextSize)))

/** The grid the elements were placed for, which can be larger than the expected one. */
export function guessGrid(model: ElementModel, measures: Measures, expected: Grid | null) {
  const areas = [...measures].filter(([id]) => !model.fixed.has(id)).map(([, { area }]) => area)

  const isEnough = ({ columns, rows }: Grid) =>
    areas.every(({ x, y, ...size }) => x + size.columns <= columns && y + size.rows <= rows)

  return [...(expected ? [expected] : []), ...GRIDS].find(isEnough) ?? GRIDS[GRIDS.length - 1]
}

/** Moves the elements of a layout that was made for a grid of another size. */
export function fitScreen(
  { model, values, screen }: Omit<LayoutScreen, 'display'>,
  from: Grid,
  to: Grid,
): Changes {
  const everything: Display = {
    ...{ columns: LINE, rows: LINE, left: 0, top: 0, cellWidth: 1, cellHeight: 1 },
    visible: { x: 0, y: 0, columns: LINE, rows: LINE },
  }

  const screens = model.hasSharedPositions ? model.screens.map(({ id }) => id) : [screen]

  return screens.flatMap((current) => {
    const target = { model, values, screen: current, display: everything }
    const measures = measureScreen(target)

    return movable(target, measures.keys(), measures).flatMap(({ id, x, y, area }) =>
      model.changeElement(values, current, id, {
        x: Math.max(0, x + fitLine(area.x, area.columns, from.columns, to.columns) - area.x),
        y: Math.max(0, y + fitLine(area.y, area.rows, from.rows, to.rows) - area.y),
      }),
    )
  })
}
