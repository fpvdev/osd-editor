import type { Attitude } from '../../log/attitude'
import { createDrawnScene } from '../../log/drawnScene'
import type { SceneOptions } from '../../log/scene'
import { readTexts } from '../fileSettings'
import { createMemory, crosshairPosition } from '../hud'
import { layoutReader } from '../model'
import type { Readings } from '../readings'
import { blinkPeriodOf, drawTranslated, HORIZON_ROWS } from '../scene'
import type { Settings } from '../settings'

const HORIZON_WIDTH = 11
const COMPASS = 'HEADING_GRAPH'
const ALTITUDES = ['ALTITUDE', 'ALTITUDE_MSL']

interface LogSceneOptions extends SceneOptions {
  readingsAt: (time: number, settings: Settings) => Readings
  missing: ReadonlySet<string>
  start: number
  /** Without small turns. */
  attitude: Attitude
}

/** Draws the OSD of a flight. */
export function createLogScene(options: LogSceneOptions) {
  const { source, values, screen, display, isSmooth, altitudeLimit } = options
  const { readingsAt, missing, start, attitude } = options
  const texts = readTexts(source)
  const { elements, settings } = layoutReader(texts)(values, screen)
  const { pilotName = '', craftName = '' } = texts.readings
  const layout = { settings, elements: elements.filter(({ id }) => !missing.has(id)) }

  const readAt = (time: number): Readings => {
    const readings = readingsAt(time, settings)

    return { ...readings, pilotName, craftName: readings.craftName || craftName }
  }

  const { maxHorizonPitch, isRollReversed, isTiltCompensated, cameraTilt } = settings
  const tilt = isTiltCompensated ? (cameraTilt * Math.PI) / 180 : 0
  const largestPitch = (maxHorizonPitch * Math.PI) / 180

  return createDrawnScene({
    display,
    isSmooth,
    blinkPeriod: blinkPeriodOf(display),
    start: () => {
      const memory = createMemory()

      return (time, isBlinkHidden) => {
        const readings = readAt(time)
        const isTooHigh = readings.altitude / 100 >= altitudeLimit

        return drawTranslated(layout, readings, display, memory, isBlinkHidden).filter(
          ({ id }) => !(isTooHigh && ALTITUDES.includes(id)),
        )
      }
    },
    drawLevel: (yaw) => {
      const level = {
        ...readAt(start),
        roll: 0,
        pitch: tilt * (1800 / Math.PI),
        yaw: Math.round((yaw * 1800) / Math.PI),
        hasHeading: true,
      }

      return drawTranslated(layout, level, display, createMemory(), false)
    },
    horizon: {
      ...crosshairPosition(display, settings),
      width: HORIZON_WIDTH,
      isRollReversed,
      offsetAt: (pitch, roll) =>
        (Math.sign(Math.cos(roll)) * (pitch - tilt) * HORIZON_ROWS) / largestPitch,
    },
    compass: layout.elements.find(({ id }) => id === COMPASS) ?? null,
    attitude,
  })
}
