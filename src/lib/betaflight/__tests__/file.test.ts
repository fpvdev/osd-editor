import { expect, test } from 'vitest'

import { BETAFLIGHT_FORMAT, isOsdSetting } from '../file'
import { createModel, createSource } from '../model'

const DIFF = `# version
# Betaflight / STM32F405 (S405) 2026.12.0 Dec 11 2026 / 10:00:00

# master
set osd_vbat_pos = 2433
set osd_altitude_pos = 18900
set osd_units = IMPERIAL
set craft_name = Quad

profile 0

# save configuration
save
`

const model = createModel(DIFF)
const values = BETAFLIGHT_FORMAT.parse(DIFF)

test('reads a diff with the defaults of Betaflight and keeps the rest of the file', () => {
  const battery = { x: 1, y: 12, look: 0, isEnabled: true }

  expect(model.elementOf(values, 1, 'MAIN_BATT_VOLTAGE')).toEqual(battery)
  expect(model.elementOf(values, 2, 'MAIN_BATT_VOLTAGE').isEnabled).toBe(false)
  expect(model.elementOf(values, 1, 'ALTITUDE')).toEqual({ x: 20, y: 14, look: 1, isEnabled: true })
  expect(model.elementOf(values, 3, 'WARNINGS')).toEqual({ x: 20, y: 13, look: 0, isEnabled: true })
  expect(values.get('osd_units')).toBe(0)
  expect(BETAFLIGHT_FORMAT.write(DIFF, new Map())).toBe(DIFF)
})

test('writes the place, the profiles and the look of an element', () => {
  const place = { x: 45, y: 18, look: 3 }
  const moved = new Map([...values, ...model.changeElement(values, 1, 'ALTITUDE', place)])
  const changes = model.changeElement(moved, 2, 'ALTITUDE', { isEnabled: true })
  const text = BETAFLIGHT_FORMAT.write(DIFF, new Map(changes), isOsdSetting)

  expect(model.elementOf(BETAFLIGHT_FORMAT.parse(text), 2, 'ALTITUDE')).toEqual({
    ...place,
    isEnabled: true,
  })
  expect(text).toBe(`# Betaflight / STM32F405 (S405) 2026.12.0 Dec 11 2026 / 10:00:00
set osd_vbat_pos = 2433
set osd_altitude_pos = 56909
set osd_units = IMPERIAL
save
`)
})

test('a new layout fits the goggles', () => {
  const source = createSource('hdzero')
  const created = createModel(source)
  const placed = BETAFLIGHT_FORMAT.parse(source)

  expect(created.goggles.chosen(placed)).toBe('hdzero')
  expect(created.elementOf(placed, 1, 'CROSSHAIRS')).toMatchObject({ x: 23, y: 8 })
  expect(created.elementOf(placed, 1, 'ITEM_TIMER_2')).toMatchObject({ x: 43, y: 2 })
  // Usual builds of Betaflight have no settings for the grid.
  expect(source).toContain('\n# osd_canvas_width = 50\n')
})
