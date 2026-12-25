import { expect, test } from 'vitest'

import { readParamFile } from '../paramFile'

const text = (value: string) => [...value].map((char) => char.charCodeAt(0))
const float = (value: number) => [...new Uint8Array(new Float32Array([value]).buffer)]

const FILE = new Uint8Array([
  ...[0x1b, 0x67, 3, 0, 3, 0],
  ...[1, 0x70, ...text('OSD_TYPE'), 5],
  ...[0, 0],
  ...[4, 0x64, ...text('W_ACRVO'), ...float(3.6)],
  ...[2, 0x36, ...text('RSSI'), 0xff, 0xff],
])

test('a parameter file is unpacked', () => {
  const { params, count } = readParamFile(FILE)

  expect(count).toBe(3)

  expect([...params]).toEqual([
    ['OSD_TYPE', 5],
    ['OSD_W_ACRVO', 3.6],
    ['OSD_W_RSSI', -1],
  ])
})

test('the beginning of a parameter file is unpacked', () => {
  expect(readParamFile(FILE.subarray(0, 25)).params.size).toBe(1)
})

test('default values are unpacked', () => {
  const { params, defaults } = readParamFile(
    new Uint8Array([
      ...[0x1c, 0x67, 2, 0, 2, 0],
      ...[0x12, 0x40, ...text('ALT_X'), 0x2c, 1, 0xff, 0xff],
      ...[1, 0x04, ...text('Y'), 7],
    ]),
  )

  expect([...params]).toEqual([
    ['ALT_X', 300],
    ['ALT_Y', 7],
  ])

  expect([...defaults!]).toEqual([
    ['ALT_X', -1],
    ['ALT_Y', 7],
  ])
})
