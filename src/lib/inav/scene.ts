import { placeGlyphs, type Display } from '../osd/display'
import type { Layout } from '../osd/firmware'
import type { Scene } from '../osd/scene'
import type { SceneId } from '../osd/scenes'

import type { ElementId } from './elements'
import { readingsAt } from './flight'
import { createMemory, crosshairPosition } from './hud'
import { drawOsd } from './screen'
import type { Settings } from './settings'

const BLINK_PERIOD = 1
const HORIZON_ROWS = 4.5

export function createScene(
  layout: Layout<ElementId, Settings>,
  sceneId: SceneId,
  display: Display,
): Scene {
  const { settings } = layout
  const { x, y } = crosshairPosition(display, settings)

  return {
    display,
    blinkPeriod: BLINK_PERIOD,
    start: () => {
      const memory = createMemory()

      return (time, isBlinkHidden) => {
        const readings = readingsAt(time, sceneId, settings)

        return placeGlyphs(drawOsd(layout, readings, display, memory, isBlinkHidden), display)
      }
    },
    horizonAt: (time) => {
      const { roll, pitch } = readingsAt(time, sceneId, settings)

      return {
        x,
        y,
        roll: (roll * Math.PI) / 1800,
        offset: ((-pitch / 10) * HORIZON_ROWS) / settings.maxHorizonPitch,
      }
    },
  }
}
