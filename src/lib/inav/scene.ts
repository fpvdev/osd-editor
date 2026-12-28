import { placeGlyphs, type Display } from '../osd/display'
import type { Layout } from '../osd/firmware'
import { SAMPLE_TIMES, type Scene } from '../osd/scene'
import { SCENES, type SceneId } from '../osd/scenes'

import { translateSymbols } from './betaflightSymbols'
import type { ElementId } from './elements'
import { readingsAt, widestReadings } from './flight'
import { createMemory, crosshairPosition } from './hud'
import type { Readings } from './readings'
import { drawOsd } from './screen'
import type { Settings } from './settings'

const BLINK_PERIOD = 1
const ANALOG_BLINK_PERIODS = { pal: 0.32, ntsc: 0.27 }
/** The horizon is so far from the crosshair at the largest pitch. */
export const HORIZON_ROWS = 4.5

export const blinkPeriodOf = ({ video }: Display) =>
  video ? ANALOG_BLINK_PERIODS[video] : BLINK_PERIOD

type DrawArguments = Parameters<typeof drawOsd> extends [unknown, ...infer Rest] ? Rest : never

export const drawTranslated = (layout: Layout<ElementId, Settings>, ...rest: DrawArguments) =>
  translateSymbols(drawOsd(layout, ...rest), layout.settings)

/** Everything that the elements can show, with the largest values that a flight can have. */
export function* drawSamples(
  layout: Layout<ElementId, Settings>,
  display: Display,
  known: Partial<Readings>,
) {
  const { settings } = layout
  const widest = { ...widestReadings(settings), ...known }

  yield drawTranslated(layout, widest, display, createMemory(), false)

  for (const { id } of SCENES) {
    const memory = createMemory()

    for (const time of SAMPLE_TIMES) {
      const readings = { ...readingsAt(time, id, settings), ...known }

      yield drawTranslated(layout, readings, display, memory, false)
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
  const { settings } = layout
  const { x, y } = crosshairPosition(display, settings)

  return {
    display,
    blinkPeriod: blinkPeriodOf(display),
    start: () => {
      const memory = createMemory()

      return (time, isBlinkHidden) => {
        const readings = { ...readingsAt(time, sceneId, settings), ...known }

        return placeGlyphs(
          drawTranslated(layout, readings, display, memory, isBlinkHidden),
          display,
        )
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
