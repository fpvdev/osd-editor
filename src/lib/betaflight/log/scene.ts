import type { Attitude } from '../../log/attitude'
import { createDrawnScene } from '../../log/drawnScene'
import type { SceneOptions } from '../../log/scene'
import { clamp } from '../../numbers'
import { drawOsd } from '../draw'
import { readTexts } from '../fileSettings'
import { layoutReader } from '../model'
import type { Readings } from '../readings'
import { BLINK_PERIOD, LEVEL_ROW, rowsPerDegree } from '../scene'

const HORIZON = 'ARTIFICIAL_HORIZON'
const HORIZON_WIDTH = 9
const COMPASS = 'COMPASS_BAR'

interface LogSceneOptions extends SceneOptions {
  readingsAt: (time: number) => Readings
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
  const find = (id: string) => layout.elements.find((element) => element.id === id)
  const { x = 0, y = 0 } = find(HORIZON) ?? {}
  const { isHorizonInverted, maxHorizonPitch } = settings

  /** The horizon stops at the largest pitch, as in the goggles. */
  const offsetAt = (pitch: number) => {
    const degrees = (pitch * 180) / Math.PI
    const shown = clamp(degrees, -maxHorizonPitch, maxHorizonPitch)

    return shown * rowsPerDegree(settings) * (isHorizonInverted ? -1 : 1)
  }

  const readAt = (time: number): Readings => {
    const readings = readingsAt(time)

    return { ...readings, pilotName, craftName: readings.craftName || craftName }
  }

  return createDrawnScene({
    display,
    isSmooth,
    blinkPeriod: BLINK_PERIOD,
    start: () => (time, isBlinkHidden) => {
      const readings = readAt(time)
      const isTooHigh = readings.altitude / 100 >= altitudeLimit

      return drawOsd(layout, readings, isBlinkHidden).filter(
        ({ id }) => !(isTooHigh && id === 'ALTITUDE'),
      )
    },
    drawLevel: (yaw) => {
      const level = { ...readAt(start), roll: 0, pitch: 0, yaw: Math.round((yaw * 1800) / Math.PI) }

      return drawOsd(layout, level, false)
    },
    horizon: {
      x,
      y: y + LEVEL_ROW,
      width: HORIZON_WIDTH,
      isRollReversed: isHorizonInverted,
      offsetAt,
    },
    compass: find(COMPASS) ?? null,
    attitude,
  })
}
