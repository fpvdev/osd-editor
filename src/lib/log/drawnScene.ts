import { writtenGlyphs, type Display, type DrawnElement } from '../osd/display'

import type { Attitude } from './attitude'
import { createCells } from './cells'
import { COMPASS_MIDDLE, COMPASS_TURN, createCompass } from './compass'
import { FRAMES_PER_SECOND, osdFrameAt, type LogScene } from './scene'

const HORIZON = 'ARTIFICIAL_HORIZON'

interface DrawnSceneOptions {
  display: Display
  isSmooth: boolean
  /** Seconds from one blink to the next. */
  blinkPeriod: number
  /** Gives a function that draws the frames in the order of time. */
  start: () => (time: number, isBlinkHidden: boolean) => DrawnElement[]
  /** Draws level flight in a direction, given in radians. */
  drawLevel: (yaw: number) => DrawnElement[]
  horizon: {
    /** The cell of the crosshair. */
    x: number
    y: number
    /** How many cells it is wide. */
    width: number
    isRollReversed?: boolean
    /** How many rows the horizon is above the crosshair. */
    offsetAt: (pitch: number, roll: number) => number
  }
  /** The element with the compass and the place of its first cell. */
  compass: { id: string; x: number; y: number } | null
  /** Without small turns. */
  attitude: Attitude
}

const glyphsOf = (id: string, drawn: DrawnElement[]) =>
  drawn
    .filter((element) => element.id === id)
    .flatMap((element) => [...writtenGlyphs(element)].map(({ glyph }) => glyph))

/** Draws a flight of INAV or Betaflight, with a smooth horizon and compass when they are wanted. */
export function createDrawnScene(options: DrawnSceneOptions): LogScene {
  const { display, isSmooth, blinkPeriod, start, drawLevel, attitude } = options
  const { x, y, width, isRollReversed, offsetAt } = options.horizon
  const level = drawLevel(0)
  const [glyph] = glyphsOf(HORIZON, level)
  const compass = glyphsOf(options.compass?.id ?? '', level).length > 0 ? options.compass : null

  const turn = Array.from({ length: compass ? COMPASS_TURN : 0 }, (_, i) => {
    const drawn = drawLevel((i / COMPASS_TURN) * 2 * Math.PI)

    return glyphsOf(compass?.id ?? '', drawn)[COMPASS_MIDDLE]
  })

  const compassAt = compass && createCompass({ ...compass, turn, yawAt: attitude.yawAt })
  const smoothElements = isSmooth ? [HORIZON, compass?.id] : []

  const cellsAt = createCells(() => {
    const draw = start()

    return (frame) => {
      const time = frame / FRAMES_PER_SECOND

      return draw(time, time % blinkPeriod < blinkPeriod / 2).filter(
        ({ id }) => !smoothElements.includes(id),
      )
    }
  }, display)

  return {
    frameAt: osdFrameAt,
    cellsAt,
    horizonAt:
      isSmooth && glyph !== undefined
        ? (time) => ({
            glyph,
            x,
            y,
            width,
            roll: attitude.rollAt(time) * (isRollReversed ? -1 : 1),
            offset: offsetAt(attitude.pitchAt(time), attitude.rollAt(time)),
          })
        : null,
    ribbonsAt: isSmooth && compassAt ? (time) => [compassAt(time)] : null,
  }
}
