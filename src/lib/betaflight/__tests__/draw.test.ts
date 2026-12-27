import { expect, test } from 'vitest'

import { describeDrawing } from '../../osd/__tests__/drawing'
import { PLACE } from '../../osd/__tests__/frame'
import { drawOsd } from '../draw'
import type { ElementId } from '../elements'
import type { Readings } from '../readings'
import reference from '../reference.json'
import type { Settings } from '../settings'

test.each(reference.map((scenario, i) => ({ ...scenario, number: i + 1 })))(
  'draws the elements of scenario $number like Betaflight',
  ({ settings, readings, type, frames }) => {
    const sensors = { ...readings, date: new Date(readings.date) } as Readings

    const drawn = Object.keys(frames).map((id) => {
      const elements = [{ id: id as ElementId, ...PLACE, type }]
      const layout = { elements, settings: settings as Settings }

      return [id, describeDrawing((isBlinkHidden) => drawOsd(layout, sensors, isBlinkHidden))]
    })

    expect(Object.fromEntries(drawn)).toEqual(frames)
  },
)
