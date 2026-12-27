import type { Changes, Values } from '../values'

import { createDisplay, type Area, type Display, type Grid } from './display'
import { findEquivalent, type Equivalent } from './equivalents'
import { FALLBACK_DISPLAY } from './goggles'
import { importSettings } from './importSettings'
import { enableElement, fitLine, guessGrid, measureScreen, type Measures } from './layout'
import type { ElementState, OsdModel } from './model'

/** A layout that screens are taken from. */
export interface ImportSource {
  name: string
  model: OsdModel
  values: Values
}

/** A layout that gets the screens. */
export interface ImportTarget {
  model: OsdModel
  values: Values
  displayOf: (values: Values, screen: number) => Display
}

/** A layout as the goggles show it. */
export const createTarget = (model: OsdModel, values: Values, goggles: string): ImportTarget => ({
  model,
  values,
  displayOf: (current, screen) =>
    model.displayOf(goggles, current, screen, 'wide') ?? FALLBACK_DISPLAY,
})

export interface ImportOptions {
  /** The grid that the source is made for. */
  grid: Grid
  /** The screen of the source for each screen of the target that is replaced. */
  screens: ReadonlyMap<number, number>
  hasSettings: boolean
}

export interface ImportPlan {
  changes: Changes
  /** How many elements the screens get. */
  count: number
  /** The names of the elements that the target has nothing for. */
  missing: string[]
  /** Elements that show something a bit different now. */
  replaced: { from: string; to: string }[]
  /** Some elements stay where the other screens of the target have them. */
  hasKeptPlaces: boolean
}

/** What a layout gets from another one. */
export interface ImportedScreens {
  changes: Changes
  /** The screens that have got new elements. */
  screens: number[]
}

/** The screens of a layout that show something. */
export const filledScreens = ({ model, values }: Omit<ImportSource, 'name'>) =>
  model.screens
    .map(({ id, label }) => ({
      id,
      label,
      count: model.elements.filter((element) => model.elementOf(values, id, element).isEnabled)
        .length,
    }))
    .filter(({ id, count }) => count > 0 && model.isScreenOn(values, id))

/** The grid of the goggles, unless one of the screens needs a larger one. */
export const sourceGrid = (source: ImportSource, goggles: Grid) =>
  filledScreens(source)
    .map(({ id }) => {
      const measures = measureScreen({ ...source, screen: id, display: createDisplay(goggles) })

      return guessGrid(source.model, measures, goggles)
    })
    .reduce((largest, grid) => (grid.columns > largest.columns ? grid : largest), goggles)

/** The layout that gets the elements, with the changes made so far. */
class Draft {
  readonly model: OsdModel
  values: Values
  /** The screens whose elements must stay where they are. */
  private readonly finished: number[]

  constructor({ model, values }: ImportTarget, replaced: ReadonlyMap<number, number>) {
    this.model = model
    this.values = values

    // Betaflight has the warnings in all profiles, so one element does not make a layout.
    this.finished = filledScreens({ model, values })
      .filter(({ id, count }) => !replaced.has(id) && count > 1)
      .map(({ id }) => id)
  }

  finish(screen: number) {
    this.finished.push(screen)
  }

  isFinished(id: string) {
    return this.model.hasSharedPositions && this.finished.some((screen) => this.isOn(screen, id))
  }

  apply(changes: Changes) {
    this.values = new Map([...this.values, ...changes])
  }

  change(screen: number, id: string, change: Partial<ElementState>) {
    this.apply(this.model.changeElement(this.values, screen, id, change))
  }

  isOn(screen: number, id: string) {
    return this.model.elementOf(this.values, screen, id).isEnabled
  }

  isUsed(id: string) {
    return this.model.screens.some((screen) => this.isOn(screen.id, id))
  }

  clear(screen: number) {
    for (const id of this.model.elements) {
      if (this.isOn(screen, id)) {
        this.change(screen, id, { isEnabled: false })
      }
    }
  }
}

interface Added extends Equivalent {
  /** The element of the source and the cells that it takes there. */
  from: string
  area: Area
  /** Elements that must stay where they are, because other screens show them too. */
  kept: Set<string>
}

/** Turns on the elements that show what the screen of the source shows. */
function addElements(
  draft: Draft,
  { model, values }: ImportSource,
  measures: Measures,
  [from, to]: [number, number],
  middle: { x: number; y: number },
) {
  const added: Added[] = []
  const missing: string[] = []

  for (const [id, { area }] of measures) {
    const equivalent = findEquivalent(id, model.elementOf(values, from, id).look, {
      from: model.firmware,
      to: draft.model.firmware,
      values,
      target: draft.values,
      isOn: (other) => model.elementOf(values, from, other).isEnabled,
      isKnown: (other) => draft.model.elements.includes(other),
      isTaken: (other) => draft.isOn(to, other),
      isUsed: (other) => draft.isUsed(other),
    })

    if (!equivalent || equivalent.elements.some((element) => draft.isOn(to, element.id))) {
      missing.push(id)
      continue
    }

    const kept = new Set<string>()

    for (const { id: next, look, settings = [] } of equivalent.elements) {
      draft.apply(settings)

      if (draft.isFinished(next)) {
        kept.add(next)
        draft.change(to, next, { isEnabled: true })
      } else {
        draft.change(to, next, { isEnabled: true, look, ...middle })
      }
    }

    added.push({ ...equivalent, from: id, area, kept })
  }

  return { added, missing }
}

/** Gives the first cell to each of the elements that take the place of one element. */
function placeAreas({ isRow }: Added, areas: Area[], area: Area, from: Grid, to: Area) {
  const total = isRow ? areas.reduce((sum, { columns }) => sum + columns, 0) : null
  let x = to.x + fitLine(area.x, area.columns, from.columns, to.columns, total ?? undefined)

  return areas.map(({ columns, rows }) => {
    const place = {
      x: isRow ? x : to.x + fitLine(area.x, area.columns, from.columns, to.columns, columns),
      y: to.y + fitLine(area.y, area.rows, from.rows, to.rows, rows),
    }

    x += columns

    return place
  })
}

/**
 * The same text can be longer in another firmware. Elements that got into the way of others move
 * to the nearest free place, but not when they were like this before.
 */
function moveApart(
  draft: Draft,
  screen: number,
  display: Display,
  added: Added[],
  before: Measures,
) {
  const origins = new Map(
    added.flatMap(({ elements, from }) => elements.map(({ id }) => [id, from] as const)),
  )

  const kept = new Set(added.flatMap((item) => [...item.kept]))
  const measure = () => measureScreen({ ...draft, screen, display })

  const isInTheWay = (id: string, overlaps: Set<string>) =>
    [...overlaps].some((other) => !before.get(origins.get(id)!)?.overlaps.has(origins.get(other)!))

  const crowded = [...measure()]
    .filter(([id, { overlaps }]) => !kept.has(id) && isInTheWay(id, overlaps))
    .sort(([, a], [, b]) => a.area.columns * a.area.rows - b.area.columns * b.area.rows)

  for (const [id] of crowded) {
    const { overlaps } = measure().get(id)!

    if (isInTheWay(id, overlaps)) {
      draft.change(screen, id, { isEnabled: false })
      draft.apply(enableElement({ ...draft, screen, display }, id))
    }
  }
}

const limit = (value: number, max: number) => Math.max(0, Math.min(max, value))

interface Placing {
  screen: number
  display: Display
  added: Added[]
  grid: Grid
  /** The place of an element in the source, when it fits the target as it is. */
  placeOf: ((id: string) => { x: number; y: number }) | null
}

/** Moves the new elements to their places. Returns whether some had to stay at another one. */
function placeElements(draft: Draft, { screen, display, added, grid, placeOf }: Placing) {
  const { maxColumn, maxRow, fixed } = draft.model
  const measures = measureScreen({ ...draft, screen, display })
  let hasKeptPlaces = false

  for (const item of added) {
    const areas = item.elements.map(({ id }) => measures.get(id)!.area)
    const places = placeAreas(item, areas, item.area, grid, display.visible)

    for (const [i, { id }] of item.elements.entries()) {
      if (fixed.has(id)) {
        continue
      }

      const now = draft.model.elementOf(draft.values, screen, id)

      const { x, y } = placeOf?.(item.from) ?? {
        x: limit(now.x + places[i].x - areas[i].x, maxColumn),
        y: limit(now.y + places[i].y - areas[i].y, maxRow),
      }

      if (!item.kept.has(id)) {
        draft.change(screen, id, { x, y })
      } else if (x !== now.x || y !== now.y) {
        hasKeptPlaces = true
      }
    }
  }

  return hasKeptPlaces
}

/** Fills one screen of the draft with the elements of a screen of the source. */
function takeScreen(
  draft: Draft,
  source: ImportSource,
  [from, to]: [number, number],
  display: Display,
  grid: Grid,
) {
  const { visible } = display
  const before = measureScreen({ ...source, screen: from, display: createDisplay(grid) })

  // The elements are measured far from the edges, and get their places after that.
  const middle = {
    x: visible.x + Math.floor(visible.columns / 2),
    y: visible.y + Math.floor(visible.rows / 2),
  }

  const { added, missing } = addElements(draft, source, before, [from, to], middle)

  const isSame =
    source.model.firmware === draft.model.firmware &&
    visible.columns === grid.columns &&
    visible.rows === grid.rows

  const placeOf = isSame ? (id: string) => source.model.elementOf(source.values, from, id) : null
  const hasKeptPlaces = placeElements(draft, { screen: to, display, added, grid, placeOf })

  if (!isSame) {
    moveApart(draft, to, display, added, before)
  }

  draft.finish(to)

  return { added, missing, hasKeptPlaces }
}

/** Prepares the changes that put screens of one layout into another one. */
export function planImport(
  source: ImportSource,
  target: ImportTarget,
  { grid, screens, hasSettings }: ImportOptions,
): ImportPlan {
  const draft = new Draft(target, screens)

  for (const screen of screens.keys()) {
    draft.apply(target.model.prepareScreen(draft.values, screen))
    draft.clear(screen)
  }

  if (hasSettings) {
    draft.apply(importSettings(source, draft))
  }

  const results = [...screens].map(([to, from]) =>
    takeScreen(draft, source, [from, to], target.displayOf(draft.values, to), grid),
  )

  const added = results.flatMap((result) => result.added)
  const missing = results.flatMap((result) => result.missing)
  const close = added.filter(({ isClose, elements }) => isClose && elements.length > 0)
  const labelOf = (id: string) => source.model.labels[id]

  const replaced = new Map(
    close.map(({ from, elements }) => [labelOf(from), target.model.labels[elements[0].id]]),
  )

  return {
    changes: [...draft.values].filter(([name, value]) => target.values.get(name) !== value),
    count: added.flatMap(({ elements }) => elements).length,
    missing: [...new Set(missing.map(labelOf))],
    replaced: [...replaced].map(([from, to]) => ({ from, to })),
    hasKeptPlaces: results.some((result) => result.hasKeptPlaces),
  }
}
