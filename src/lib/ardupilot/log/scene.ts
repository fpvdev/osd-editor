import { placeGlyphs, writtenGlyphs, type Cell, type Display } from '../../osd/display'
import type { SmoothHorizon } from '../../osd/horizon'
import type { Ribbon } from '../../osd/ribbon'
import {
  createMemory,
  drawScreen,
  hasInvertedRoll,
  horizonOffset,
  isHorizonLine,
  MESSAGE_WIDTH,
  messageScroll,
  messageText,
} from '../draw'
import { elementOf, type Params } from '../params'
import type { Sensors } from '../sensors'

import type { FlightLog } from './flightLog'

/** The OSD is drawn this often. */
const FRAMES_PER_SECOND = 10

const BLINK_PERIOD = 1
/** After so many frames the averages do not depend on where the drawing began. */
const WARM_UP_FRAMES = 20

const HORIZON = 'HORIZON'
const COMPASS = 'COMPASS'
const MESSAGE = 'MESSAGE'
/** How many glyphs the compass has for a turn and shows, and which one is in the middle. */
const COMPASS_TURN = 16
const COMPASS_WIDTH = 9
const COMPASS_MIDDLE = 4

/** Moving glyphs appear and disappear over so many cells. */
const FADE = 1.5

const TURN = 2 * Math.PI

/** The number of the OSD frame at a time of the log. */
export const osdFrameAt = (time: number) => Math.floor(time * FRAMES_PER_SECOND)

export interface LogScene {
  /** Frames in a row carry their averages on, as in ArduPilot. */
  cellsAt: (frame: number) => Map<number, Cell>
  /** Without them everything is in the cells, as in the goggles. */
  horizonAt: ((time: number) => SmoothHorizon) | null
  ribbonsAt: ((time: number) => Ribbon[]) | null
}

interface LogSceneOptions {
  log: FlightLog
  params: Params
  screen: number
  display: Display
  isSmooth: boolean
  /** This altitude and higher ones are not shown, in meters. */
  altitudeLimit: number
}

/** The altitude ladder, the statistics and the altitude above terrain show it too. */
function hideAltitudes(sensors: Sensors, limit: number): Sensors {
  const visible = (altitude: number) => (altitude < limit ? altitude : NaN)

  return {
    ...sensors,
    altitude: visible(sensors.altitude),
    maxAltitude: visible(sensors.maxAltitude),
    terrainAltitude: visible(sensors.terrainAltitude),
  }
}

/** Returns the glyphs of an element in level flight. */
function glyphsOf(id: string, options: LogSceneOptions, known: Partial<Sensors> = {}) {
  const { log, params, screen, display } = options
  const level = { ...log.sensorsAt(log.start), roll: 0, pitch: 0, yaw: 0, ...known }
  const drawn = drawScreen(params, screen, level, createMemory(), false, display.video)
  const element = drawn.find((item) => item.id === id)

  return element ? [...writtenGlyphs(element)].map(({ glyph }) => glyph) : []
}

function createHorizon(options: LogSceneOptions): LogScene['horizonAt'] {
  const { log, params, screen } = options
  const [glyph] = options.isSmooth ? glyphsOf(HORIZON, options) : []

  if (glyph === undefined) {
    return null
  }

  const { x, y } = elementOf(params, screen, HORIZON)
  const direction = hasInvertedRoll(params) ? -1 : 1

  return (time) => ({
    glyph,
    x,
    y,
    roll: log.steadyRollAt(time) * direction,
    offset: horizonOffset(log.steadyPitchAt(time)),
  })
}

function createCompass(options: LogSceneOptions): ((time: number) => Ribbon) | null {
  const { log, params, screen } = options

  if (!options.isSmooth || glyphsOf(COMPASS, options).length === 0) {
    return null
  }

  const { x, y } = elementOf(params, screen, COMPASS)

  const turn = Array.from(
    { length: COMPASS_TURN },
    (_, i) => glyphsOf(COMPASS, options, { yaw: (i / COMPASS_TURN) * TURN })[COMPASS_MIDDLE],
  )

  // Two turns in a row, so that every part of the compass can be cut out.
  const glyphs = [...turn, ...turn]

  return (time) => {
    const turns = log.steadyYawAt(time) / TURN - COMPASS_MIDDLE / COMPASS_TURN

    return {
      glyphs,
      x: x - COMPASS_MIDDLE,
      y,
      visible: COMPASS_WIDTH,
      start: (turns - Math.floor(turns)) * COMPASS_TURN,
      fades: [FADE, FADE],
    }
  }
}

/** Gives the message while it is too long for its place. The text changes with the OSD frames. */
function createMessage(options: LogSceneOptions) {
  const { log, params, screen, isSmooth } = options
  const { isEnabled, x, y } = elementOf(params, screen, MESSAGE)
  let shown = { text: '', glyphs: [] as number[] }

  const readGlyphs = (text: string) =>
    [text.slice(0, MESSAGE_WIDTH), text.slice(MESSAGE_WIDTH)].flatMap((message) =>
      glyphsOf(MESSAGE, options, { message, messageAge: 0 }),
    )

  return (frame: number, time: number): Ribbon | null => {
    if (!isSmooth || !isEnabled) {
      return null
    }

    const frameTime = frame / FRAMES_PER_SECOND
    const sensors = log.sensorsAt(frameTime)
    const text = messageText(sensors, params)
    const hidden = text.length - MESSAGE_WIDTH

    if (hidden <= 0) {
      return null
    }

    if (text !== shown.text) {
      shown = { text, glyphs: readGlyphs(text) }
    }

    const age = sensors.messageAge + (time - frameTime) * 1000
    const start = messageScroll(text.length, age, true)

    return {
      glyphs: shown.glyphs,
      x,
      y,
      visible: MESSAGE_WIDTH,
      start,
      // An end is faded only when there is more text behind it.
      fades: [Math.min(FADE, start), Math.min(FADE, hidden - start)],
    }
  }
}

/** Draws the OSD of a flight. */
export function createLogScene(options: LogSceneOptions): LogScene {
  const { log, params, screen, display, isSmooth, altitudeLimit } = options
  const horizonAt = createHorizon(options)
  const compassAt = createCompass(options)
  const messageAt = createMessage(options)
  let memory = createMemory()
  let previous: number | null = null

  const draw = (frame: number) => {
    const time = frame / FRAMES_PER_SECOND
    const isBlinkHidden = time % BLINK_PERIOD < BLINK_PERIOD / 2
    const drawn = drawScreen(
      params,
      screen,
      hideAltitudes(log.sensorsAt(time), altitudeLimit),
      memory,
      isBlinkHidden,
      display.video,
    )

    const isScrolling = messageAt(frame, time) !== null

    previous = frame

    return drawn
      .filter(({ id }) => !(compassAt && id === COMPASS) && !(isScrolling && id === MESSAGE))
      .map(({ id, writes }) => ({
        id,
        writes:
          horizonAt && id === HORIZON ? writes.filter((write) => !isHorizonLine(write)) : writes,
      }))
  }

  return {
    horizonAt,
    ribbonsAt: isSmooth
      ? (time) =>
          [compassAt?.(time), messageAt(osdFrameAt(time), time)].filter((ribbon) => ribbon != null)
      : null,
    cellsAt: (frame) => {
      if (previous === null || frame !== previous + 1) {
        memory = { ...createMemory(), maxBatteryVoltage: log.highestVoltage }

        for (let i = WARM_UP_FRAMES; i > 0; i--) {
          draw(frame - i)
        }
      }

      return placeGlyphs(draw(frame), display)
    },
  }
}
