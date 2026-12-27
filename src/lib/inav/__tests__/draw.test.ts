import { expect, test } from 'vitest'

import { describeDrawing } from '../../osd/__tests__/drawing'
import { PLACE } from '../../osd/__tests__/frame'
import { HD_53 } from '../../osd/display'
import type { Placement } from '../../osd/firmware'
import type { ElementId } from '../elements'
import { createMemory } from '../hud'
import type { Readings } from '../readings'
import reference from '../reference.json'
import { drawOsd } from '../screen'
import type { Settings } from '../settings'

test.each(reference.map((scenario, i) => ({ ...scenario, number: i + 1 })))(
  'draws the elements of scenario $number like INAV',
  ({ settings, readings, frames, together }) => {
    const sensors = { ...readings, date: new Date(readings.date) } as Readings

    const describe = (elements: Placement<ElementId>[]) =>
      describeDrawing((isBlinkHidden) => {
        const layout = { elements, settings: settings as Settings }

        return drawOsd(layout, sensors, HD_53, createMemory(), isBlinkHidden)
      })

    const drawn = Object.keys(frames).map((id) => [
      id,
      describe([{ id: id as ElementId, ...PLACE }]),
    ])

    expect(Object.fromEntries(drawn)).toEqual(frames)
    expect(describe(together.elements as Placement<ElementId>[])).toBe(together.frame)
  },
)
