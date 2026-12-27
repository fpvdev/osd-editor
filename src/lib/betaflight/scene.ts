import { placeGlyphs, type Display } from '../osd/display'
import { limitPages, type Layout } from '../osd/firmware'
import type { Scene } from '../osd/scene'
import type { SceneId } from '../osd/scenes'

import { drawOsd } from './draw'
import type { ElementId } from './elements'
import { readingsAt } from './flight'
import type { Settings } from './settings'

const BLINK_PERIOD = 0.5
const STEPS_PER_ROW = 9
const PITCH_STEPS = 25
/** The row where a level horizon is drawn, counted from the position of the element. */
const LEVEL_ROW = 4.1

export function createScene(
  layout: Layout<ElementId, Settings>,
  sceneId: SceneId,
  display: Display,
): Scene {
  const { settings, elements } = layout
  const horizon = elements.find(({ id }) => id === 'ARTIFICIAL_HORIZON')
  const x = horizon?.x ?? (display.columns - 1) / 2
  const y = horizon ? horizon.y + LEVEL_ROW : (display.rows - 1) / 2
  const rowsPerDegree = PITCH_STEPS / STEPS_PER_ROW / (settings.maxHorizonPitch || PITCH_STEPS)

  return {
    display,
    blinkPeriod: BLINK_PERIOD,
    start: (_, fontPages) => (time, isBlinkHidden) => {
      const drawn = drawOsd(layout, readingsAt(time, sceneId, settings), isBlinkHidden)

      return placeGlyphs(limitPages(drawn, fontPages), display)
    },
    horizonAt: (time) => {
      const { roll, pitch } = readingsAt(time, sceneId, settings)

      return { x, y, roll: (roll * Math.PI) / 1800, offset: (-pitch / 10) * rowsPerDegree }
    },
  }
}
