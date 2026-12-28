import { expect, test } from 'vitest'

import { describeDrawing } from '../../osd/__tests__/drawing'
import { PLACE } from '../../osd/__tests__/frame'
import type { Placement } from '../../osd/firmware'
import type { ElementId } from '../elements'
import { efficiencyAt } from '../flight'
import { createMemory } from '../hud'
import type { Readings } from '../readings'
import reference from '../reference.json'
import { drawOsd } from '../screen'
import type { Settings } from '../settings'

test.each(reference.map((scenario, i) => ({ ...scenario, number: i + 1 })))(
  'draws the elements of scenario $number like INAV',
  ({ grid, settings, readings, frames, together }) => {
    const { current, voltage, groundSpeed, throttle } = readings

    const sensors = {
      ...readings,
      date: new Date(readings.date),
      efficiency: efficiencyAt(current, voltage, groundSpeed),
      shownThrottle: throttle,
    } as Readings

    const describe = (elements: Placement<ElementId>[]) =>
      describeDrawing((isBlinkHidden) => {
        const layout = { elements, settings: settings as unknown as Settings }

        return drawOsd(layout, sensors, grid, createMemory(), isBlinkHidden)
      })

    const drawn = Object.keys(frames).map((id) => [
      id,
      describe([{ id: id as ElementId, ...PLACE }]),
    ])

    expect(Object.fromEntries(drawn)).toEqual(frames)
    expect(describe(together.elements as Placement<ElementId>[])).toBe(together.frame)
  },
)
