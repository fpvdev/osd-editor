import { placeGlyphs, type Display } from '../osd/display'
import { limitPages, type Layout } from '../osd/firmware'
import { SAMPLE_TIMES, type Scene } from '../osd/scene'
import { SCENES, type SceneId } from '../osd/scenes'

import { drawOsd } from './draw'
import type { ElementId } from './elements'
import { readingsAt, widestReadings } from './flight'
import type { Readings } from './readings'
import type { Settings } from './settings'

export const BLINK_PERIOD = 0.5
const STEPS_PER_ROW = 9
const PITCH_STEPS = 25
/** The row where a level horizon is drawn, counted from the position of the element. */
export const LEVEL_ROW = 4.1

/** How fast the horizon moves with the pitch. */
export const rowsPerDegree = ({ maxHorizonPitch }: Settings) =>
  PITCH_STEPS / STEPS_PER_ROW / (maxHorizonPitch || PITCH_STEPS)

/** Everything that the elements can show, with the largest values that a flight can have. */
export function* drawSamples(layout: Layout<ElementId, Settings>, known: Partial<Readings>) {
  const { settings } = layout

  yield drawOsd(layout, { ...widestReadings(settings), ...known }, false)

  for (const { id } of SCENES) {
    for (const time of SAMPLE_TIMES) {
      yield drawOsd(layout, { ...readingsAt(time, id, settings), ...known }, false)
    }
  }
}

/** The known readings go before those of the sample flight. */
export function createScene(
  layout: Layout<ElementId, Settings>,
  sceneId: SceneId,
  display: Display,
  known: Partial<Readings> = {},
): Scene {
  const { settings, elements } = layout
  const horizon = elements.find(({ id }) => id === 'ARTIFICIAL_HORIZON')
  const x = horizon?.x ?? (display.columns - 1) / 2
  const y = horizon ? horizon.y + LEVEL_ROW : (display.rows - 1) / 2

  return {
    display,
    blinkPeriod: BLINK_PERIOD,
    start: (_, fontPages) => (time, isBlinkHidden) => {
      const readings = { ...readingsAt(time, sceneId, settings), ...known }
      const drawn = drawOsd(layout, readings, isBlinkHidden)

      return placeGlyphs(limitPages(drawn, fontPages), display)
    },
    horizonAt: (time) => {
      const { roll, pitch } = readingsAt(time, sceneId, settings)

      return {
        x,
        y,
        roll: (roll * Math.PI) / 1800,
        offset: (-pitch / 10) * rowsPerDegree(settings),
      }
    },
  }
}
