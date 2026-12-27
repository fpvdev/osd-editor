import { expect, test } from 'vitest'

import { INAV_FORMAT, isOsdSetting, layoutName, packPosition } from '../file'
import { createModel, createSource } from '../model'

const DIFF = `# INAV/MATEKF405SE 9.1.0 Aug  1 2026 / 10:00:00
# OSD [osd_layout]
osd_layout 0 15 40 2 V
osd_layout 1 0 23 0 H

# master
set name = Wing
set osd_video_system = AVATAR
set osd_units = GA

# battery_profile 1
battery_profile 1
set battery_capacity = 2200
battery_profile 2
set battery_capacity = 4000

# save configuration
save
`

test('reads a diff with the defaults of INAV and keeps the rest of the file', () => {
  const values = INAV_FORMAT.parse(DIFF)

  expect(createModel(DIFF).elementOf(values, 0, 'ALTITUDE')).toEqual({
    x: 40,
    y: 2,
    isEnabled: true,
  })
  expect(createModel(DIFF).elementOf(values, 0, 'RSSI_VALUE').isEnabled).toBe(true)
  expect(createModel(DIFF).elementOf(values, 1, 'ALTITUDE').isEnabled).toBe(false)
  expect(values.get('osd_video_system')).toBe(5)
  expect(values.get('battery_capacity')).toBe(2200)
  expect(INAV_FORMAT.write(DIFF, new Map())).toBe(DIFF)
})

test('writes changes before the configuration is saved', () => {
  const changes = new Map([
    [layoutName(0, 15), packPosition(3, 4, false)],
    [layoutName(0, 12), packPosition(5, 6, true)],
    ['osd_units', 1],
  ])

  const all = INAV_FORMAT.write(DIFF, changes)

  expect(all).toContain('osd_layout 0 15 3 4 H\n')
  expect(all).toContain('set osd_units = METRIC\n')
  expect(all).toMatch(/osd_layout 0 12 5 6 V\n# save configuration\nsave\n$/)

  expect(INAV_FORMAT.write(DIFF, changes, isOsdSetting))
    .toBe(`# INAV/MATEKF405SE 9.1.0 Aug  1 2026 / 10:00:00
osd_layout 0 15 3 4 H
osd_layout 1 0 23 0 H
set osd_video_system = AVATAR
set osd_units = METRIC
osd_layout 0 12 5 6 V
save
`)
})

test('a new layout fits the goggles', () => {
  const source = createSource('5')
  const model = createModel(source)

  expect(model.elementOf(INAV_FORMAT.parse(source), 0, 'RSSI_VALUE')).toMatchObject({
    x: 46,
    y: 0,
    isEnabled: true,
  })
})
