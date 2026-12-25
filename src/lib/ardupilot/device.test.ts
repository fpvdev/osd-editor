import { expect, test } from 'vitest'
import { compareOsd } from './device'

const params = (values: Record<string, number>) => new Map(Object.entries(values))

test('only different OSD parameters are written', () => {
  const device = params({ OSD_TYPE: 5, OSD1_ENABLE: 1, OSD1_HOME_X: 3, OSD_W_RSSI: 30, SERVO1: 1 })
  const layout = params({ OSD_TYPE: 5, OSD1_ENABLE: 1, OSD1_HOME_X: 9, OSD_W_RSSI: 30, SERVO1: 2 })
  expect(compareOsd(device, layout).changes).toEqual([{ name: 'OSD1_HOME_X', from: 3, to: 9 }])
})

test('a screen that is off on the flight controller is filled, an unknown element is not', () => {
  const device = params({ OSD_TYPE: 5, OSD1_ENABLE: 1, OSD2_ENABLE: 0 })
  const layout = params({
    OSD_TYPE: 5,
    OSD1_ENABLE: 1,
    OSD1_HOME_EN: 1,
    OSD2_ENABLE: 1,
    OSD2_HOME_X: 4,
  })
  const { changes, unsupported } = compareOsd(device, layout)
  expect(changes.map(({ name }) => name)).toEqual(['OSD2_ENABLE', 'OSD2_HOME_X'])
  expect(unsupported).toEqual(['HOME'])
})
