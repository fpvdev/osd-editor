import { placeGlyphs, type Display } from '../osd/display'
import type { Scene } from '../osd/scene'
import type { SceneId } from '../osd/scenes'

import { drawScreen } from './draw'
import { sensorsAt } from './flight'
import { startMemory } from './layout'
import { elementOf, type Params } from './params'

const PITCH_DEGREES_PER_ROW = 5
const BLINK_PERIOD = 1
const ANALOG_BLINK_PERIOD = 0.4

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
