import { expect, test } from 'vitest'

import type { Firmware } from '@/lib/symbols'
import type { Changes } from '@/lib/values'

import { VIDEO_SYSTEM } from '../../inav/fileSettings'
import { createModel, OSD_FIRMWARES } from '../firmwares'
import { createTarget, planImport, sourceGrid, type ImportOptions } from '../importScreens'

const HDZERO = String(VIDEO_SYSTEM.hdzero)

function layout(firmware: Firmware, goggles: string, changes: Changes = []) {
  const source = OSD_FIRMWARES[firmware].createSource(goggles)
  const model = createModel(source)
  const values = new Map([...model.format.parse(source), ...changes])

  return { name: firmware, model, values }
}

function convert(
  from: ReturnType<typeof layout>,
  to: ReturnType<typeof layout>,
  goggles: string,
  options: Partial<ImportOptions> = {},
) {
  const plan = planImport(from, createTarget(to.model, to.values, goggles), {
    grid: sourceGrid(from, { columns: 53, rows: 20 }),
    screens: new Map([[to.model.screens[0].id, from.model.screens[0].id]]),
    hasSettings: true,
    ...options,
  })

  const values = new Map([...to.values, ...plan.changes])
  const elementOf = (id: string) => to.model.elementOf(values, to.model.screens[0].id, id)

  return { plan, values, elementOf }
}

test('converts a screen of ArduPilot to INAV and lists what INAV does not have', () => {
  const source = layout('ardupilot', 'dji', [
    ['OSD_UNITS', 1],
    ['OSD1_STATS_EN', 1],
    ['OSD1_BAT_VOLT_X', 44],
    ['OSD1_BAT_VOLT_Y', 19],
    ['OSD1_HOME_X', 2],
    ['OSD1_HOME_Y', 0],
  ])

  const { plan, values, elementOf } = convert(source, layout('inav', HDZERO), HDZERO)

  expect(plan.missing).toEqual(['Flight statistics'])
  expect(values.get('osd_units')).toBe(0)
  expect(elementOf('MAIN_BATT_VOLTAGE')).toMatchObject({ x: 41, y: 17, isEnabled: true })

  // One element of ArduPilot shows both of them.
  expect(elementOf('HOME_DIR')).toMatchObject({ x: 2, y: 0, isEnabled: true })
  expect(elementOf('HOME_DIST')).toMatchObject({ x: 3, y: 0, isEnabled: true })
})

test('joins elements for ArduPilot and names the ones that become different', () => {
  const { plan, elementOf } = convert(
    layout('betaflight', 'dji'),
    layout('ardupilot', 'dji'),
    'dji',
  )

  expect(plan.replaced).toEqual([{ from: 'Craft name', to: 'Callsign' }])
  expect(elementOf('HORIZON').isEnabled).toBe(true)
  expect(elementOf('FLTIME').isEnabled).toBe(true)
})

test('copies a screen of the same firmware as it is', () => {
  const source = layout('ardupilot', 'dji', [['OSD1_ALTITUDE_X', 17]])
  const { plan } = convert(source, layout('ardupilot', 'dji'), 'dji')

  expect(plan.changes).toEqual([['OSD1_ALTITUDE_X', 17]])
})

test('keeps the places of the elements that another profile of Betaflight shows', () => {
  const source = layout('ardupilot', 'dji', [['OSD1_BAT_VOLT_X', 30]])
  const target = layout('betaflight', 'dji')
  const before = target.model.elementOf(target.values, 1, 'MAIN_BATT_VOLTAGE')

  const { plan, elementOf } = convert(source, target, 'dji', { screens: new Map([[2, 1]]) })

  expect(plan.hasKeptPlaces).toBe(true)
  expect(elementOf('MAIN_BATT_VOLTAGE')).toEqual(before)
})
