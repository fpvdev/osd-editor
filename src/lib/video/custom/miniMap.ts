import type { FlightLog } from '../../log/flightLog'
import type { Display } from '../../osd/display'
import type { Values } from '../../values'

import { AS_IN_LOG, aircraftOf, aircraftSetting, pathOf } from './aircraft'
import { lastPlace, MIN_SIZE, resizeGroup, squareGrid, type CustomGroup } from './customGroup'
import { MAP_STYLES } from './mapStyles'
import { createMapPainter } from './paintMap'
import {
  backgroundSetting,
  checkSetting,
  colorSetting,
  opacitySetting,
  readColor,
  resetLook,
  waypointSettings,
} from './settings'

const ID = 'CUSTOM_MAP'

const SIZE = 'CUSTOM_MAP_SIZE'
const AIRCRAFT_ICON = 'CUSTOM_MAP_AIRCRAFT'
const STYLE = 'CUSTOM_MAP_STYLE'
const SCALE = 'CUSTOM_MAP_SCALE'
const ROUND = 'CUSTOM_MAP_ROUND'
const TURNING = 'CUSTOM_MAP_TURNING'
const COLOR = 'CUSTOM_MAP_COLOR'
const PATH = 'CUSTOM_MAP_PATH'
const FLOWN = 'CUSTOM_MAP_FLOWN'
const FLOWN_OPACITY = 'CUSTOM_MAP_FLOWN_OPACITY'
const HOME = 'CUSTOM_MAP_HOME'
const WAYPOINTS = 'CUSTOM_MAP_WAYPOINTS'
const WAYPOINT_COLOR = 'CUSTOM_MAP_WAYPOINT_COLOR'
const BACKGROUND = 'CUSTOM_MAP_BACKGROUND'
const OPACITY = 'CUSTOM_MAP_OPACITY'
const STYLE_OPACITY = 'CUSTOM_MAP_STYLE_OPACITY'
const OUTLINE = 'CUSTOM_MAP_OUTLINE'
const OUTLINE_OPACITY = 'CUSTOM_MAP_OUTLINE_OPACITY'
const OUTLINE_WIDTH = 'CUSTOM_MAP_OUTLINE_WIDTH'

/** Pixels of the picture. */
const MAX_OUTLINE = 12

/** What a reset gives back. The size stays. */
const USUAL_LOOK = {
  [AIRCRAFT_ICON]: AS_IN_LOG,
  [STYLE]: 0,
  [SCALE]: 500,
  [ROUND]: 1,
  [TURNING]: 0,
  [COLOR]: 0x6fdc5a,
  [PATH]: 1,
  [FLOWN]: 0x6fdc5a,
  [FLOWN_OPACITY]: 50,
  [HOME]: 0xffffff,
  [WAYPOINTS]: 1,
  [WAYPOINT_COLOR]: 0xffd60a,
  [BACKGROUND]: 0x000000,
  [OPACITY]: 50,
  [STYLE_OPACITY]: 100,
  [OUTLINE]: 0xffffff,
  [OUTLINE_OPACITY]: 75,
  [OUTLINE_WIDTH]: 2,
}

/** The value is the number of the option. */
const STYLES = ['No map', ...MAP_STYLES.map(({ label }) => label)].map((label, i) => ({
  id: String(i),
  label,
}))

/** Meters from side to side. */
const SCALES = [200, 500, 1000, 2000, 5000].map((meters) => ({
  id: String(meters),
  label: meters < 1000 ? `${meters} m wide` : `${meters / 1000} km wide`,
}))

const SHAPES = [
  { id: '1', label: 'Round', icon: 'round' },
  { id: '0', label: 'Square', icon: 'square' },
] as const

const DIRECTIONS = [
  { id: '0', label: 'North up', icon: 'north' },
  { id: '1', label: 'Heading up', icon: 'heading' },
] as const

/** In the pixels of the picture. */
const USUAL_HEIGHT = 324

const maxSize = ({ visible, columns, cellWidth, cellHeight }: Display) =>
  Math.floor(Math.min(visible.rows, (columns * cellWidth) / cellHeight))

const sizeOf = (values: Values, display: Display) =>
  squareGrid(values.get(SIZE), USUAL_HEIGHT, maxSize(display), display)

const readSetting = (values: Values, name: keyof typeof USUAL_LOOK) =>
  values.get(name) ?? USUAL_LOOK[name]

const readStyle = (values: Values) => MAP_STYLES[readSetting(values, STYLE) - 1] ?? null

function readLook(values: Values, flight: FlightLog) {
  const read = (name: keyof typeof USUAL_LOOK) => readSetting(values, name)

  return {
    aircraft: aircraftOf(read(AIRCRAFT_ICON), flight),
    color: readColor(read(COLOR)),
    hasPath: read(PATH) === 1,
    flown: readColor(read(FLOWN)),
    flownOpacity: read(FLOWN_OPACITY),
    home: readColor(read(HOME)),
    hasWaypoints: read(WAYPOINTS) === 1,
    waypointColor: readColor(read(WAYPOINT_COLOR)),
    style: readStyle(values),
    styleOpacity: read(STYLE_OPACITY),
    background: readColor(read(BACKGROUND)),
    opacity: read(OPACITY),
    outline: {
      color: readColor(read(OUTLINE)),
      opacity: read(OUTLINE_OPACITY),
      width: read(OUTLINE_WIDTH),
    },
    isRound: read(ROUND) === 1,
    isTurning: read(TURNING) === 1,
  }
}

export const MINI_MAP: CustomGroup = {
  labels: { [ID]: 'Mini-map' },
  shared: [SIZE, ...Object.keys(USUAL_LOOK)],
  sizeOf,

  /** In the middle of the left side. */
  usualPlace(values, _, display) {
    const { y } = lastPlace(sizeOf(values, display), display)

    return { x: display.visible.x, y: Math.round((display.visible.y + y) / 2) }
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
      choices: [
        {
          name: 'Map',
          label: 'Map',
          options: STYLES,
          value: String(readSetting(values, STYLE)),
          change: (id) => [[STYLE, Number(id)]],
        },
        {
          name: 'Scale',
          label: 'Scale',
          options: SCALES,
          value: String(readSetting(values, SCALE)),
          change: (id) => [[SCALE, Number(id)]],
        },
      ],
      icons: [
        {
          name: 'Shape',
          label: 'Shape',
          options: SHAPES,
          value: String(readSetting(values, ROUND)),
          change: (id) => [[ROUND, Number(id)]],
        },
        {
          name: 'Direction',
          label: 'Direction',
          options: DIRECTIONS,
          value: String(readSetting(values, TURNING)),
          change: (id) => [[TURNING, Number(id)]],
        },
        aircraftSetting(AIRCRAFT_ICON, look.aircraft),
      ],
      checks: [checkSetting(PATH, 'Path', look.hasPath), ...waypoints.checks],
      size: {
        name: 'Rows',
        label: 'Size',
        value: sizeOf(values, display).rows,
        min: MIN_SIZE,
        max: maxSize(display),
        change: (rows) => resizeGroup(MINI_MAP, values, display, [[SIZE, rows]]),
      },
      colors: [
        colorSetting(FLOWN, {
          part: 'path',
          name: 'Color of the flown path',
          label: 'Flown path',
          value: look.flown,
          opacity: opacitySetting(FLOWN_OPACITY, 'Opacity of the flown path', look.flownOpacity),
          isDisabled: !look.hasPath,
        }),
        ...waypoints.colors,
        colorSetting(COLOR, {
          part: 'dot',
          name: 'Color of the aircraft',
          label: 'Aircraft',
          value: look.color,
        }),
        colorSetting(HOME, {
          part: 'home',
          name: 'Color of the home',
          label: 'Home',
          value: look.home,
        }),
        look.style
          ? {
              part: 'map',
              name: 'Opacity of the map',
              label: 'Map',
              opacity: opacitySetting(STYLE_OPACITY, 'Opacity of the map', look.styleOpacity),
            }
          : backgroundSetting(
              { color: BACKGROUND, opacity: OPACITY },
              { color: look.background, opacity: look.opacity },
            ),
        {
          ...colorSetting(OUTLINE, {
            part: 'outline',
            name: 'Outline of the map',
            label: 'Outline',
            value: look.outline.color,
          }),
          opacity: opacitySetting(OUTLINE_OPACITY, 'Opacity of the outline', look.outline.opacity),
          width: {
            name: 'Width of the outline',
            label: 'Width',
            value: look.outline.width,
            min: 0,
            max: MAX_OUTLINE,
            change: (width) => [[OUTLINE_WIDTH, width]],
          },
        },
      ],
      toggles: [],
    }
  },

  isInLog: ({ positions }) => positions !== null,

  creditOf: (values) => readStyle(values)?.credit,

  createPainter(values, _, display, part) {
    const { rows, columns } = sizeOf(values, display)
    const side = rows * display.cellHeight
    // The cells can be a little wider than the map.
    const edge = (columns * display.cellWidth - side) / 2
    const { path, headingAt, steadyHeadingAt } = pathOf(part)

    const look = readLook(values, part.flight)

    const { paint, ...loader } = createMapPainter({
      look,
      side,
      meters: readSetting(values, SCALE),
      path,
      headingAt,
      turnAt: look.isTurning ? steadyHeadingAt : null,
    })

    return {
      ...loader,
      paint: (context, time) => {
        context.translate(edge, 0)
        paint(context, time)
      },
    }
  },
}
