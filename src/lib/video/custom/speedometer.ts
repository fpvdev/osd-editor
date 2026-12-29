import type { FlightLog } from '../../log/flightLog'
import { flownSpan } from '../../log/flightPath'
import { FRAMES_PER_SECOND, osdFrameAt } from '../../log/scene'
import { createSteady } from '../../log/steady'
import { STRETCH } from '../../osd/display'
import { SPEED_UNITS } from '../../osd/speedUnits'
import type { Values } from '../../values'

import { lastPlace, type CustomGroup, type FlightPart } from './customGroup'
import { gaugeGrid, gaugeSize, placeGauge } from './gauge'
import { createSpeedometerPainter, SPEEDOMETER_STYLES, type Speed } from './paintSpeedometer'
import { backgroundSetting, checkSetting, colorSetting, readColor, resetLook } from './settings'

const GROUND = 'CUSTOM_SPEEDOMETER_GROUND'
const AIR = 'CUSTOM_SPEEDOMETER_AIR'

const SIZE = 'CUSTOM_SPEEDOMETER_SIZE'
const STYLE = 'CUSTOM_SPEEDOMETER_STYLE'
const VALUE = 'CUSTOM_SPEEDOMETER_VALUE'
const COLOR = 'CUSTOM_SPEEDOMETER_COLOR'
const LINES = 'CUSTOM_SPEEDOMETER_LINES'
const BACKGROUND = 'CUSTOM_SPEEDOMETER_BACKGROUND'
const OPACITY = 'CUSTOM_SPEEDOMETER_OPACITY'
const SHADOW = 'CUSTOM_SPEEDOMETER_SHADOW'

/** What a reset gives back. The size stays. */
const USUAL_LOOK = {
  [STYLE]: 0,
  [VALUE]: 1,
  [COLOR]: 0x6fdc5a,
  [LINES]: 0xffffff,
  [BACKGROUND]: 0x000000,
  [OPACITY]: 50,
  [SHADOW]: 1,
}

const speedOf = (flight: FlightLog, id: string) =>
  id === AIR ? flight.airspeedAt : flight.groundSpeedAt

function readLook(values: Values) {
  const read = (name: keyof typeof USUAL_LOOK) => values.get(name) ?? USUAL_LOOK[name]

  return {
    style: (SPEEDOMETER_STYLES[read(STYLE)] ?? SPEEDOMETER_STYLES[0]).id,
    hasValue: read(VALUE) === 1,
    color: readColor(read(COLOR)),
    lines: readColor(read(LINES)),
    background: readColor(read(BACKGROUND)),
    opacity: read(OPACITY),
    hasShadow: read(SHADOW) === 1,
  }
}

/** Meters per second. The GPS tells the speed in steps, and the needle goes over them. */
const NEEDLE_SLACK = 0.2

type SpeedAt = (time: number) => number

interface KnownSpeed {
  steadyAt: SpeedAt
  highest: number
}

/** The look is changed often, and the speed stays the same. */
const knownSpeeds = new WeakMap<SpeedAt, KnownSpeed>()

/** In meters per second. */
function readSpeed(flight: FlightLog, speedAt: SpeedAt): KnownSpeed {
  const known = knownSpeeds.get(speedAt)

  if (known) {
    return known
  }

  const { start, end } = flight
  const steadyAt = createSteady({ valueAt: speedAt, start, end, slack: NEEDLE_SLACK })
  const { from, to } = flownSpan(flight, { from: start, to: end })
  let highest = 0

  for (let time = from; time <= to; time += 1 / FRAMES_PER_SECOND) {
    highest = Math.max(highest, steadyAt(time))
  }

  const speed = { steadyAt, highest }

  knownSpeeds.set(speedAt, speed)

  return speed
}

function speedIn({ flight, speedUnit }: FlightPart, id: string): Speed {
  const speedAt = speedOf(flight, id)!
  const { steadyAt, highest } = readSpeed(flight, speedAt)
  const scale = SPEED_UNITS[speedUnit]
  // Every firmware has its own way to a whole number.
  const toWhole = flight.firmware === 'ardupilot' && id === GROUND ? Math.round : Math.trunc

  return {
    name: id === AIR ? 'AIR' : 'GROUND',
    unit: speedUnit,
    speedAt: (time) => steadyAt(time) * scale,
    shownAt: (time) => toWhole(speedAt(osdFrameAt(time) / FRAMES_PER_SECOND) * scale),
    highest: highest * scale,
  }
}

export const SPEEDOMETERS: CustomGroup = {
  labels: { [GROUND]: 'Ground speedometer', [AIR]: 'Air speedometer' },
  shared: [SIZE, ...Object.keys(USUAL_LOOK)],
  sizeOf: (values, display) => gaugeGrid(values, SIZE, display),

  /** Side by side from the lower left corner. */
  usualPlace(values, id, display) {
    const size = gaugeGrid(values, SIZE, display)
    const width = Math.ceil(size.columns / (display.isStretched ? STRETCH : 1))

    return {
      x: display.visible.x + (id === AIR ? width : 0),
      y: lastPlace(size, display).y,
    }
  },

  settings(values, display) {
    const look = readLook(values)
    const isArc = look.style === 'arc'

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
          options: SPEEDOMETER_STYLES,
          value: look.style,
          change: (id) => [[STYLE, SPEEDOMETER_STYLES.findIndex((option) => option.id === id)]],
        },
      ],
      icons: [],
      checks: [checkSetting(VALUE, 'Value', look.hasValue)],
      size: gaugeSize(SPEEDOMETERS, values, SIZE, display),
      colors: [
        colorSetting(COLOR, {
          part: 'needle',
          name: isArc ? 'Color of the arc' : 'Color of the needle',
          label: isArc ? 'Arc' : 'Needle',
          value: look.color,
        }),
        colorSetting(LINES, {
          part: 'ticks',
          name: isArc ? 'Color of the value' : 'Color of the scale and the value',
          label: isArc ? 'Value' : 'Scale and value',
          value: look.lines,
        }),
        ...(isArc ? [] : [background]),
      ],
      toggles: isArc ? [checkSetting(SHADOW, 'Shadow', look.hasShadow)] : [],
    }
  },

  isInLog: (flight, id) => speedOf(flight, id) !== null,

  createPainter(values, id, display, part) {
    const paint = createSpeedometerPainter(readLook(values), speedIn(part, id))

    return { paint: placeGauge(paint, gaugeGrid(values, SIZE, display), display) }
  },
}
