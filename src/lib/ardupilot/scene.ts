import { placeGlyphs, type Display } from '../osd/display'
import { SAMPLE_TIMES, type Scene } from '../osd/scene'
import { SCENES, type SceneId } from '../osd/scenes'

import { createMemory, drawScreen, type Memory } from './draw'
import { chargedVoltage, sensorsAt, widestSensors } from './flight'
import { elementOf, type Params } from './params'
import type { Sensors } from './sensors'

const PITCH_DEGREES_PER_ROW = 5
const BLINK_PERIOD = 1
const ANALOG_BLINK_PERIOD = 0.4

const startMemory = ({ current }: Sensors, params: Params): Memory => ({
  ...createMemory(),
  averageCurrent: current,
  maxBatteryVoltage: chargedVoltage(params),
})

/** Everything that the elements can show, with the largest values that a flight can have. */
export function* drawSamples(params: Params, screen: number, { video }: Display) {
  for (const sensors of widestSensors(params)) {
    yield drawScreen(params, screen, sensors, startMemory(sensors, params), false, video)
  }

  for (const { id } of SCENES) {
    const memory = startMemory(sensorsAt(0, id, params), params)

    for (const time of SAMPLE_TIMES) {
      yield drawScreen(params, screen, sensorsAt(time, id, params), memory, false, video)
    }
  }
}

export function createScene(
  params: Params,
  screen: number,
  sceneId: SceneId,
  display: Display,
): Scene {
  const { columns, rows, isStretched } = display
  const element = elementOf(params, screen, 'HORIZON')
  const hasHorizon = element.isEnabled && !isStretched
  const { x, y } = hasHorizon ? element : { x: (columns - 1) / 2, y: (rows - 1) / 2 }

  return {
    display,
    blinkPeriod: display.video ? ANALOG_BLINK_PERIOD : BLINK_PERIOD,
    start: (startTime) => {
      const memory = startMemory(sensorsAt(startTime, sceneId, params), params)

      return (time, isBlinkHidden) => {
        const sensors = sensorsAt(time, sceneId, params)

        const drawn = drawScreen(params, screen, sensors, memory, isBlinkHidden, display.video)

        return placeGlyphs(drawn, display)
      }
    },
    horizonAt: (time) => {
      const { roll, pitch } = sensorsAt(time, sceneId, params)

      return { x, y, roll, offset: (pitch * 180) / Math.PI / PITCH_DEGREES_PER_ROW }
    },
  }
}
