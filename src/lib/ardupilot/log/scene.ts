import { createCells } from '../../log/cells'
import { COMPASS_MIDDLE, COMPASS_TURN, createCompass, FADE } from '../../log/compass'
import { FRAMES_PER_SECOND, osdFrameAt, type LogScene, type SceneOptions } from '../../log/scene'
import { writtenGlyphs } from '../../osd/display'
import type { Ribbon } from '../../osd/ribbon'
import {
  createMemory,
  drawScreen,
  hasAviationHorizon,
  hasInvertedRoll,
  horizonOffset,
  isMovingPart,
  ladderSize,
  MESSAGE_WIDTH,
  messageScroll,
  messageText,
} from '../draw'
import { elementOf } from '../params'
import type { Sensors } from '../sensors'

import type { ArdupilotLog } from './flightLog'

const BLINK_PERIOD = 1

const HORIZON = 'HORIZON'
const COMPASS = 'COMPASS'
const MESSAGE = 'MESSAGE'
const LADDERS = 'SIDEBARS'
const HORIZON_WIDTH = 9

/** The rows between two long ticks of a ladder. */
const LADDER_INTERVAL = 3
/** Here a long tick is on the upper edge of the first row, so that the glyphs make one picture. */
const LADDER_SEAM = 0.86

/** The cells are higher than wide. */
const LADDER_FADE = 1
/** The arrows are lower than their cells, so the ticks can come closer to them. */
const ARROW_EDGE = 0.2
const ARROW_FADE = 0.35

const TURN = 2 * Math.PI

interface LogSceneOptions extends SceneOptions {
  log: ArdupilotLog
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
  const { log, values: params, screen, display } = options
  const level = { ...log.sensorsAt(log.start), roll: 0, pitch: 0, yaw: 0, ...known }
  const drawn = drawScreen(params, screen, level, createMemory(), false, display.video)
  const element = drawn.find((item) => item.id === id)

  return element ? [...writtenGlyphs(element)].map(({ glyph }) => glyph) : []
}

function createHorizon(options: LogSceneOptions): LogScene['horizonAt'] {
  const { log, values: params, screen } = options
  const [glyph] = options.isSmooth ? glyphsOf(HORIZON, options) : []

  if (glyph === undefined) {
    return null
  }

  const { x, y } = elementOf(params, screen, HORIZON)
  const direction = hasInvertedRoll(params) ? -1 : 1
  const isAviation = hasAviationHorizon(params)

  return (time) => {
    const roll = log.steadyAttitude.rollAt(time)
    const pitch = log.steadyAttitude.pitchAt(time)
    const isTurned = isAviation && Math.cos(roll) < 0

    return {
      glyph,
      x,
      y,
      width: HORIZON_WIDTH,
      roll: roll * direction,
      offset: horizonOffset(isTurned ? -pitch : pitch),
    }
  }
}

function createSmoothCompass(options: LogSceneOptions) {
  const { log, values: params, screen } = options

  if (!options.isSmooth || glyphsOf(COMPASS, options).length === 0) {
    return null
  }

  const { x, y } = elementOf(params, screen, COMPASS)

  const turn = Array.from(
    { length: COMPASS_TURN },
    (_, i) => glyphsOf(COMPASS, options, { yaw: (i / COMPASS_TURN) * TURN })[COMPASS_MIDDLE],
  )

  return createCompass({ turn, x: x - COMPASS_MIDDLE, y, yawAt: log.steadyAttitude.yawAt })
}

/** Gives the ladders without their values, which change with the OSD frames. */
function createLadders(options: LogSceneOptions) {
  const { log, values: params, screen, altitudeLimit } = options
  const { height, middle, speed, altitude } = ladderSize(params)

  const rows = glyphsOf(LADDERS, options, {
    hasAirspeed: true,
    airspeed: (LADDER_SEAM * speed.interval) / speed.scale,
  }).slice(0, LADDER_INTERVAL)

  if (!options.isSmooth || rows.length === 0) {
    return null
  }

  // Betaflight and INAV have no glyphs for it. Theirs have a long tick in the middle of every cell.
  const isPicture = new Set(rows).size === LADDER_INTERVAL
  const tick = isPicture ? 0 : 0.5
  const { x, y } = elementOf(params, screen, LADDERS)

  const glyphs = Array.from({ length: height + LADDER_INTERVAL }, (_, i) =>
    isPicture ? rows[i % LADDER_INTERVAL] : rows[0],
  )

  const ladderOf = ({ column, interval, scale }: typeof speed, value: number): Ribbon => {
    // A long tick is in the middle of the first row when the value is a multiple of the interval.
    const intervals = (value * scale) / interval + (0.5 - tick) / LADDER_INTERVAL

    return {
      glyphs,
      isVertical: true,
      x: x + column,
      y,
      visible: height,
      start: (Math.ceil(intervals) - intervals) * LADDER_INTERVAL,
      fades: [LADDER_FADE, LADDER_FADE],
      gap: { cell: middle, edge: ARROW_EDGE, fade: ARROW_FADE },
    }
  }

  return (frame: number, time: number) => {
    const isAltitudeVisible = log.sensorsAt(frame / FRAMES_PER_SECOND).altitude < altitudeLimit
    const ladders = [ladderOf(speed, log.steadyAirspeedAt(time))]

    if (isAltitudeVisible) {
      ladders.push(ladderOf(altitude, log.steadyAltitudeAt(time)))
    }

    return ladders
  }
}

/** Gives the message while it is too long for its place. The text changes with the OSD frames. */
function createMessage(options: LogSceneOptions) {
  const { log, values: params, screen, isSmooth } = options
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
  const { log, values: params, screen, display, isSmooth, altitudeLimit } = options
  const horizonAt = createHorizon(options)
  const compassAt = createSmoothCompass(options)
  const laddersAt = createLadders(options)
  const messageAt = createMessage(options)
  const partlySmooth = [horizonAt && HORIZON, laddersAt && LADDERS]

  const start = () => {
    const memory = { ...createMemory(), maxBatteryVoltage: log.highestVoltage }

    return (frame: number) => {
      const time = frame / FRAMES_PER_SECOND
      const isBlinkHidden = time % BLINK_PERIOD < BLINK_PERIOD / 2
      const sensors = hideAltitudes(log.sensorsAt(time), altitudeLimit)
      const drawn = drawScreen(params, screen, sensors, memory, isBlinkHidden, display.video)
      const isScrolling = messageAt(frame, time) !== null

      return drawn
        .filter(({ id }) => !(compassAt && id === COMPASS) && !(isScrolling && id === MESSAGE))
        .map(({ id, writes }) => ({
          id,
          writes: partlySmooth.includes(id)
            ? writes.filter((write) => !isMovingPart(write))
            : writes,
        }))
    }
  }

  const ribbonsAt = (time: number) => {
    const frame = osdFrameAt(time)
    const ribbons = [compassAt?.(time), messageAt(frame, time), ...(laddersAt?.(frame, time) ?? [])]

    return ribbons.filter((ribbon) => ribbon != null)
  }

  return {
    frameAt: osdFrameAt,
    horizonAt,
    ribbonsAt: isSmooth ? ribbonsAt : null,
    cellsAt: createCells(start, display),
  }
}
