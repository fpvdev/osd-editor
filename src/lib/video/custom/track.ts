import type { FlightLog } from '../../log/flightLog'
import { courseOf, flownSpan, readPath, type FlightPath, type LogSpan } from '../../log/flightPath'
import type { Positions } from '../../log/positions'
import type { Display } from '../../osd/display'
import type { Values } from '../../values'

import { lastPlace, MIN_SIZE, resizeGroup, squareGrid, type CustomGroup } from './customGroup'
import { AIRCRAFT, createTrackPainter } from './paintTrack'
import {
  backgroundSetting,
  checkSetting,
  colorSetting,
  opacitySetting,
  readColor,
  resetLook,
} from './settings'

const ID = 'CUSTOM_TRACK'

const SIZE = 'CUSTOM_TRACK_SIZE'
const AIRCRAFT_ICON = 'CUSTOM_TRACK_AIRCRAFT'
const COLOR = 'CUSTOM_TRACK_COLOR'
const FLOWN = 'CUSTOM_TRACK_FLOWN'
const REST = 'CUSTOM_TRACK_REST'
const REST_OPACITY = 'CUSTOM_TRACK_REST_OPACITY'
const BACKGROUND = 'CUSTOM_TRACK_BACKGROUND'
const OPACITY = 'CUSTOM_TRACK_OPACITY'
const SHADOW = 'CUSTOM_TRACK_SHADOW'

/** Instead of the number of an icon. */
const AS_IN_LOG = -1

/** What a reset gives back. The size stays. */
const USUAL_LOOK = {
  [AIRCRAFT_ICON]: AS_IN_LOG,
  [COLOR]: 0x6fdc5a,
  [FLOWN]: 0x6fdc5a,
  [REST]: 0xffffff,
  [REST_OPACITY]: 50,
  [BACKGROUND]: 0x000000,
  [OPACITY]: 0,
  [SHADOW]: 1,
}

/** In the pixels of the picture. */
const USUAL_HEIGHT = 324

const maxSize = ({ visible, columns, cellWidth, cellHeight }: Display) =>
  Math.floor(Math.min(visible.rows, (columns * cellWidth) / cellHeight))

const sizeOf = (values: Values, display: Display) =>
  squareGrid(values.get(SIZE), USUAL_HEIGHT, maxSize(display), display)

function readLook(values: Values, flight: FlightLog) {
  const read = (name: keyof typeof USUAL_LOOK) => values.get(name) ?? USUAL_LOOK[name]

  return {
    aircraft: AIRCRAFT[read(AIRCRAFT_ICON)]?.id ?? flight.aircraft ?? 'dot',
    color: readColor(read(COLOR)),
    flown: readColor(read(FLOWN)),
    rest: readColor(read(REST)),
    restOpacity: read(REST_OPACITY),
    background: readColor(read(BACKGROUND)),
    opacity: read(OPACITY),
    hasShadow: read(SHADOW) === 1,
  }
}

interface KnownPath {
  span: LogSpan
  path: FlightPath
}

/** The look is changed often, and the path stays the same. */
const lastPaths = new WeakMap<Positions, KnownPath>()

function pathOf(positions: Positions, span: LogSpan) {
  const last = lastPaths.get(positions)

  if (last && last.span.from === span.from && last.span.to === span.to) {
    return last.path
  }

  const path = readPath(positions, span)

  lastPaths.set(positions, { span, path })

  return path
}

export const TRACK: CustomGroup = {
  labels: { [ID]: 'Flight track' },
  shared: [SIZE, ...Object.keys(USUAL_LOOK)],
  sizeOf,

  /** In the middle of the right side. */
  usualPlace(values, _, display) {
    const { x, y } = lastPlace(sizeOf(values, display), display)

    return { x, y: Math.round((display.visible.y + y) / 2) }
  },

  settings(values, display, flight) {
    const look = readLook(values, flight)

    return {
      reset: resetLook(values, USUAL_LOOK),
      choices: [
        {
          name: 'Aircraft',
          label: 'Aircraft',
          options: AIRCRAFT,
          value: look.aircraft,
          change: (id) => [[AIRCRAFT_ICON, AIRCRAFT.findIndex((option) => option.id === id)]],
        },
      ],
      checks: [],
      size: {
        name: 'Rows',
        label: 'Size',
        value: sizeOf(values, display).rows,
        min: MIN_SIZE,
        max: maxSize(display),
        change: (rows) => resizeGroup(TRACK, values, display, [[SIZE, rows]]),
      },
      colors: [
        colorSetting(COLOR, {
          part: 'dot',
          name: 'Color of the aircraft',
          label: 'Aircraft',
          value: look.color,
        }),
        colorSetting(FLOWN, {
          part: 'path',
          name: 'Color of the flown path',
          label: 'Flown path',
          value: look.flown,
        }),
        colorSetting(REST, {
          part: 'home',
          name: 'Color of the home and the path ahead',
          label: 'Home and path ahead',
          value: look.rest,
          opacity: opacitySetting(REST_OPACITY, 'Opacity of the path ahead', look.restOpacity),
        }),
        backgroundSetting(
          { color: BACKGROUND, opacity: OPACITY },
          { color: look.background, opacity: look.opacity },
        ),
      ],
      toggles: [checkSetting(SHADOW, 'Shadow', look.hasShadow)],
    }
  },

  isInLog: ({ positions }) => positions !== null,

  createPaint(values, _, display, { flight, span }) {
    const { rows, columns } = sizeOf(values, display)
    const size = { width: columns * display.cellWidth, height: rows * display.cellHeight }

    const path = pathOf(flight.positions!, flownSpan(flight, span))

    return createTrackPainter(
      readLook(values, flight),
      size,
      path,
      flight.headingAt ?? courseOf(path),
    )
  },
}
