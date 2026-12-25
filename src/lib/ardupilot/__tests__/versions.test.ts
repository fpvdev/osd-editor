import { expect, test } from 'vitest'

import { compareParams } from '../device'
import type { ParamDocs } from '../docs'
import { RENAMES } from '../versions'

const OLD = new Map([
  ['ARMING_CHECK', 1],
  ['GPS_TYPE', 9],
  ['GPS_POS1_X', 0.2],
  ['RNGFND1_MAX_CM', 700],
  ['SR0_EXTRA1', 4],
  ['SYSID_THISMAV', 1],
  ['FS_SHORT_TIMEOUT', 1.5],
  ['THR_MAX', 100],
])

const NEW = new Map([
  ['ARMING_SKIPCHK', 0],
  ['GPS1_TYPE', 1],
  ['GPS1_POS_X', 0],
  ['MAV1_EXTRA1', 4],
  ['MAV_SYSID', 3],
  ['THR_MAX', 75],
])

const docs: ParamDocs = {
  version: '4.7',
  vehicle: 'plane',
  get: (name) => (name === 'RNGFND1_MAX' || NEW.has(name) ? { label: '', text: '' } : undefined),
}

test('writes a file of an older version with the names and units of the firmware', () => {
  const { changes, unsupported } = compareParams(NEW, OLD, docs)

  expect(changes).toEqual([
    { name: 'GPS1_TYPE', from: 1, to: 9, origin: 'GPS_TYPE' },
    { name: 'GPS1_POS_X', from: 0, to: 0.2, origin: 'GPS_POS1_X' },
    { name: 'MAV_SYSID', from: 3, to: 1, origin: 'SYSID_THISMAV' },
    { name: 'THR_MAX', from: 75, to: 100 },
    { name: 'RNGFND1_MAX', from: undefined, to: 7, origin: 'RNGFND1_MAX_CM' },
  ])

  expect(unsupported).toEqual(['FS_SHORT_TIMEOUT'])
})

test('writes a file of a newer version to an older firmware', () => {
  const newer = new Map([...NEW, ['RNGFND1_MAX', 7.5], ['ARMING_SKIPCHK', -1]] as [
    string,
    number,
  ][])

  const { changes } = compareParams(OLD, newer, docs)

  expect(changes.map(({ name, to }) => [name, to])).toEqual([
    ['ARMING_CHECK', 0],
    ['GPS_TYPE', 1],
    ['GPS_POS1_X', 0],
    ['SYSID_THISMAV', 3],
    ['THR_MAX', 75],
    ['RNGFND1_MAX_CM', 750],
  ])
})

test('turns arming checks into skipped checks', () => {
  const { up, down } = RENAMES.find(({ from }) => from === 'ARMING_CHECK')!

  expect([0, 1, 0x1ffffe - 4].map(up)).toEqual([-1, 0, 4])
  expect([-1, 0, 4].map(down)).toEqual([0, 1, 0x1ffffe - 4])
})
