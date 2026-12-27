import { expect, test } from 'vitest'

import { acceptChanges } from '../../values'
import { isOsdParam, PARAM_FORMAT, parseParams, writeParams } from '../file'

const FILES = {
  'Mission Planner':
    '#NOTE: Plane: My\r\nARMING_REQUIRE,1\r\nOSD_W_AVGCELLV,3.6\r\nOSD1_HOME_X,-1\r\n',
  MAVProxy: 'ARMING_REQUIRE   1\nOSD_W_AVGCELLV   3.6\nOSD1_HOME_X      -1 # home\n',
  QGroundControl:
    '# Vehicle-Id Component-Id Name Value Type\n1\t1\tARMING_REQUIRE\t1\t2\n1\t1\tOSD_W_AVGCELLV\t3.6\t9\n1\t1\tOSD1_HOME_X\t-1\t2\n',
}

test.each(Object.entries(FILES))('reads and writes a file of %s', (_, source) => {
  const params = { ARMING_REQUIRE: 1, OSD_W_AVGCELLV: 3.6, OSD1_HOME_X: -1 }

  expect(Object.fromEntries(parseParams(source))).toEqual(params)
  expect(writeParams(source, new Map())).toBe(source)

  const changes = new Map([
    ['OSD1_HOME_X', 12],
    ['OSD4_FLAP_EN', 1],
  ])

  const all = writeParams(source, changes)

  expect(Object.fromEntries(parseParams(all))).toEqual({
    ...params,
    OSD1_HOME_X: 12,
    OSD4_FLAP_EN: 1,
  })

  expect(parseParams(writeParams(source, changes, isOsdParam)).has('ARMING_REQUIRE')).toBe(false)

  expect([...parseParams(writeParams(source, changes, (name) => changes.has(name)))]).toEqual([
    ...changes,
  ])
})

test('written values become the source, and undo gives the values before', () => {
  const history = {
    past: [new Map(), new Map([['A', 10]])],
    present: new Map([
      ['A', 10],
      ['B', 5],
    ]),
    future: [],
  }

  const result = acceptChanges(PARAM_FORMAT, 'A,0\nB,1\n', history, new Map([['A', 10]]))

  expect(result.source).toBe('A,10\nB,1\n')

  expect(result.history).toEqual({
    past: [new Map([['A', 0]]), new Map()],
    present: new Map([['B', 5]]),
    future: [],
  })
})
