import type { FlightLog } from '../../log/flightLog'
import type { Display } from '../../osd/display'
import type { Values } from '../../values'

import { AS_IN_LOG, aircraftOf, aircraftSetting, pathOf } from './aircraft'
import { lastPlace, MIN_SIZE, resizeGroup, squareGrid, type CustomGroup } from './customGroup'
import { createTrackPainter } from './paintTrack'
import {
  backgroundSetting,
  checkSetting,
  colorSetting,
  opacitySetting,
  readColor,
  resetLook,
  waypointSettings,
} from './settings'

const ID = 'CUSTOM_TRACK'

const SIZE = 'CUSTOM_TRACK_SIZE'
const AIRCRAFT_ICON = 'CUSTOM_TRACK_AIRCRAFT'
const COLOR = 'CUSTOM_TRACK_COLOR'
const FLOWN = 'CUSTOM_TRACK_FLOWN'
const REST = 'CUSTOM_TRACK_REST'
const REST_OPACITY = 'CUSTOM_TRACK_REST_OPACITY'
const WAYPOINTS = 'CUSTOM_TRACK_WAYPOINTS'
const WAYPOINT_COLOR = 'CUSTOM_TRACK_WAYPOINT_COLOR'
const BACKGROUND = 'CUSTOM_TRACK_BACKGROUND'
const OPACITY = 'CUSTOM_TRACK_OPACITY'
const SHADOW = 'CUSTOM_TRACK_SHADOW'

/** What a reset gives back. The size stays. */
const USUAL_LOOK = {
  [AIRCRAFT_ICON]: AS_IN_LOG,
  [COLOR]: 0x6fdc5a,
  [FLOWN]: 0x6fdc5a,
  [REST]: 0xffffff,
  [REST_OPACITY]: 50,
  [WAYPOINTS]: 1,
  [WAYPOINT_COLOR]: 0xffd60a,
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
    aircraft: aircraftOf(read(AIRCRAFT_ICON), flight),
    color: readColor(read(COLOR)),
    flown: readColor(read(FLOWN)),
    rest: readColor(read(REST)),
    restOpacity: read(REST_OPACITY),
    hasWaypoints: read(WAYPOINTS) === 1,
    waypointColor: readColor(read(WAYPOINT_COLOR)),
    background: readColor(read(BACKGROUND)),
    opacity: read(OPACITY),
    hasShadow: read(SHADOW) === 1,
  }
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

    const waypoints = waypointSettings(
      { isShown: WAYPOINTS, color: WAYPOINT_COLOR },
      { isShown: look.hasWaypoints, color: look.waypointColor },
      flight,
    )

    return {
      reset: resetLook(values, USUAL_LOOK),
      choices: [],
      icons: [aircraftSetting(AIRCRAFT_ICON, look.aircraft)],
      checks: waypoints.checks,
      size: {
        name: 'Rows',
        label: 'Size',
        value: sizeOf(values, display).rows,
        min: MIN_SIZE,
        max: maxSize(display),
        change: (rows) => resizeGroup(TRACK, values, display, [[SIZE, rows]]),
      },
      colors: [
        ...waypoints.colors,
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

  createPainter(values, _, display, part) {
    const { rows, columns } = sizeOf(values, display)
    const size = { width: columns * display.cellWidth, height: rows * display.cellHeight }

    const { path, headingAt } = pathOf(part)

    return { paint: createTrackPainter(readLook(values, part.flight), size, path, headingAt) }
  },
}
