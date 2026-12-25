import { expect, test } from 'vitest'

import { docsFor, type ParamDocsFile } from '../docs'
import { createRows, groupRows, isOutOfRange, meaningOf, searchRows } from '../paramRows'

const FILE: ParamDocsFile = {
  version: '4.7',
  vehicles: ['plane', 'copter'],
  choices: [
    [
      [0, 'Manual'],
      [5, 'FBWA'],
    ],
    [[0, 'Stabilize']],
    [
      [0, 'Decimals'],
      [2, 'Inverted roll'],
    ],
  ],
  params: {
    FLTMODE1: [
      [1, { label: 'Flight mode 1', text: 'For the switch', values: 0 }],
      [2, { label: 'Flight mode 1', text: 'For the switch', values: 1 }],
    ],
    OSD_OPTIONS: [[3, { label: 'Options', text: 'Change the display', bits: 2 }]],
    RLL_RATE: [[1, { label: 'Roll rate', text: 'Of the switch', range: [10, 500] }]],
    STAT_RUNTIME: [[3, { label: 'Runtime', text: '', readOnly: true }]],
  },
}

const base = new Map([
  ['FLTMODE1', 5],
  ['OSD_OPTIONS', 5],
  ['RLL_RATE', 180],
  ['STAT_RUNTIME', 100],
  ['OSD2_ENABLE', 0],
])

const docs = docsFor(FILE, base.keys())

test('describes values for the vehicle of the file', () => {
  expect(docs.vehicle).toBe('plane')
  expect(meaningOf(docs.get('FLTMODE1'), 5)).toBe('FBWA')
  expect(meaningOf(docs.get('OSD_OPTIONS'), 5)).toBe('Decimals, Inverted roll')
  expect(isOutOfRange(docs.get('RLL_RATE'), 600)).toBe(true)
  expect(docs.get('constructor')).toBeUndefined()
})

test('marks changes and values that are not default', () => {
  const rows = createRows({
    base,
    params: new Map([...base, ['RLL_RATE', 200]]),
    defaults: new Map([
      ['FLTMODE1', 5],
      ['RLL_RATE', 180],
      ['OSD_OPTIONS', 1],
      ['STAT_RUNTIME', 0],
    ]),
    docs,
  })

  const names = (key: 'isChanged' | 'isCustom') =>
    rows.filter((row) => row[key]).map(({ name }) => name)

  expect(names('isChanged')).toEqual(['RLL_RATE'])
  expect(names('isCustom')).toEqual(['OSD_OPTIONS', 'RLL_RATE'])
})

test('finds parameters by the name and the description', () => {
  const rows = createRows({ base, params: base, defaults: undefined, docs })
  const find = (query: string) => searchRows(rows, query).map(({ name }) => name)

  expect(find('osd opt')).toEqual(['OSD_OPTIONS'])
  expect(find('SWITCH')).toEqual(['FLTMODE1', 'RLL_RATE'])
  expect(find('nothing')).toEqual([])
  expect(groupRows(rows)).toContainEqual({ id: 'OSD', count: 2 })
})
