import type { FlightLog } from '../../log/flightLog'
import type { LogSpan } from '../../log/flightPath'
import { clamp } from '../../numbers'
import { STRETCH, type Area, type Display, type Grid } from '../../osd/display'
import { moveLine } from '../../osd/layout'
import type { CustomSettings, ElementState, Places } from '../../osd/model'
import type { SpeedUnit } from '../../osd/speedUnits'
import type { Changes, Values } from '../../values'
import type { Overlay } from '../overlay'

type Place = Pick<ElementState, 'x' | 'y'>

/** What a video shows. */
export interface FlightPart {
  flight: FlightLog
  span: LogSpan
  speedUnit: SpeedUnit
}

/** Elements that only the video has. They share their size and look. */
export interface CustomGroup {
  labels: Record<string, string>
  /** The settings that they share. */
  shared: string[]
  sizeOf: (values: Values, display: Display) => Grid
  /** Where a new element is. */
  usualPlace: (values: Values, id: string, display: Display) => Place
  settings: (values: Values, display: Display, flight: FlightLog) => CustomSettings
  isInLog: (flight: FlightLog, id: string) => boolean
  /** Names the authors of the pictures that the group shows. */
  creditOf?: (values: Values) => string | undefined
  /** The flight has what the group needs. */
  createPainter: (
    values: Values,
    id: string,
    display: Display,
    part: FlightPart,
  ) => Omit<Overlay, 'area'>
}

/** Rows. */
export const MIN_SIZE = 2

/** The size of a square in the picture. Its cells are higher than wide. */
export function squareGrid(
  size: number | undefined,
  usualHeight: number,
  max: number,
  display: Display,
): Grid {
  const usualSize = Math.round(usualHeight / display.cellHeight)
  const rows = clamp(size ?? usualSize, MIN_SIZE, max)

  return { rows, columns: Math.ceil((rows * display.cellHeight) / display.cellWidth - 0.01) }
}

/** The last place where an element is seen as a whole. */
export function lastPlace({ rows, columns }: Grid, display: Display): Place {
  const { visible, isStretched } = display

  return {
    x: isStretched
      ? Math.floor((display.columns - columns) / STRETCH)
      : visible.x + visible.columns - columns,
    y: visible.y + visible.rows - rows,
  }
}

/** An element can go beyond every edge, as long as one of its cells is seen. */
export function outerPlaces({ rows, columns }: Grid, display: Display): Places {
  const { visible, isStretched } = display
  const y = { first: visible.y + 1 - rows, last: visible.y + visible.rows - 1 }

  const x = isStretched
    ? { first: Math.ceil((1 - columns) / STRETCH), last: Math.floor(display.columns / STRETCH) }
    : { first: visible.x + 1 - columns, last: visible.x + visible.columns - 1 }

  return { first: { x: x.first, y: y.first }, last: { x: x.last, y: y.last } }
}

/** The size in the coordinates of the flight controller, as the places are. */
const sentSize = ({ rows, columns }: Grid, { isStretched }: Display): Grid => ({
  rows,
  columns: isStretched ? Math.ceil(columns / STRETCH) : columns,
})

/** An element on one axis of a grid. */
interface Line {
  size: number
  grid: number
}

/** Moves an element to another grid. It goes beyond the edges only as far as before. */
function carryLine(start: number, from: Line, to: Line) {
  const first = Math.min(0, start)
  const last = to.grid - to.size + Math.max(0, start + from.size - from.grid)

  return Math.max(first, Math.min(last, moveLine(start, from.size, from.grid, to.grid, to.size)))
}

export const isPlaced = (values: Values, id: string) => values.has(`${id}_X`)

/** The place can be from a display with another grid. */
export function readElement(
  group: CustomGroup,
  values: Values,
  id: string,
  display: Display,
): ElementState {
  const { visible } = display
  const size = group.sizeOf(values, display)
  const { first, last } = outerPlaces(size, display)
  const { columns, rows } = sentSize(size, display)
  const read = (name: string, missing: number) => values.get(`${id}_${name}`) ?? missing

  const { x, y } = isPlaced(values, id)
    ? {
        x: carryLine(
          read('X', 0),
          { size: read('WIDTH', columns), grid: read('COLUMNS', visible.columns) },
          { size: columns, grid: visible.columns },
        ),
        y: carryLine(
          read('Y', 0),
          { size: read('HEIGHT', rows), grid: read('ROWS', visible.rows) },
          { size: rows, grid: visible.rows },
        ),
      }
    : group.usualPlace(values, id, display)

  return {
    isEnabled: isShown(values, id),
    x: clamp(x, first.x, last.x),
    y: clamp(y, first.y, last.y),
  }
}

/** The cells on the display. */
export function areaOf(group: CustomGroup, values: Values, id: string, display: Display): Area {
  const { x, y } = readElement(group, values, id, display)

  return {
    x: display.isStretched ? Math.floor(x * STRETCH) : x,
    y,
    ...group.sizeOf(values, display),
  }
}

export const isShown = (values: Values, id: string) => values.get(`${id}_ON`) === 1

/** Keeps the size and the grid too, to find the place on another display. */
export function writeElement(
  id: string,
  { isEnabled, x, y }: ElementState,
  size: Grid,
  display: Display,
): Changes {
  const { columns, rows } = sentSize(size, display)
  const { visible } = display

  return [
    [`${id}_ON`, Number(isEnabled)],
    [`${id}_X`, x],
    [`${id}_Y`, y],
    [`${id}_WIDTH`, columns],
    [`${id}_HEIGHT`, rows],
    [`${id}_COLUMNS`, visible.columns],
    [`${id}_ROWS`, visible.rows],
  ]
}

/**
 * Applies a new size to the group. Its elements do not go further beyond the edges than before, also
 * the hidden ones, which can be shown again.
 */
export function resizeGroup(
  group: CustomGroup,
  values: Values,
  display: Display,
  size: Changes,
): Changes {
  const nextSize = group.sizeOf(new Map([...values, ...size]), display)
  const before = lastPlace(group.sizeOf(values, display), display)
  const last = lastPlace(nextSize, display)

  const moved = Object.keys(group.labels).flatMap((id) => {
    const { isEnabled, x, y } = readElement(group, values, id, display)

    const place = {
      isEnabled,
      x: Math.min(x, last.x + Math.max(0, x - before.x)),
      y: Math.min(y, last.y + Math.max(0, y - before.y)),
    }

    return isPlaced(values, id) ? writeElement(id, place, nextSize, display) : []
  })

  return [...size, ...moved]
}
