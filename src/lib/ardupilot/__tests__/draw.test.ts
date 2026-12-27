import { expect, test } from 'vitest'

import type { VideoSystem } from '../../osd/display'
import { createMemory, drawScreen } from '../draw'
import reference from '../reference.json'
import type { Sensors } from '../sensors'

const toHex = (text: string) =>
  [...text].map((character) => character.charCodeAt(0).toString(16).padStart(2, '0')).join('')

test.each(reference.map((frame, i) => ({ ...frame, number: i + 1 })))(
  'draws frame $number like ArduPilot',
  ({ params, sensors, isBlinkHidden, video, writes }) => {
    const { averageCurrent, maxBatteryVoltage } = sensors
    const memory = { ...createMemory(), averageCurrent, maxBatteryVoltage }

    const elements = drawScreen(
      new Map(Object.entries(params)),
      1,
      sensors as unknown as Sensors,
      memory,
      isBlinkHidden,
      video as VideoSystem | undefined,
    )

    const drawn = elements.flatMap((element) =>
      element.writes.map(({ x, y, page, text }) => `${x} ${y} ${page} ${toHex(text)}`),
    )

    expect(drawn).toEqual(writes)
  },
)
