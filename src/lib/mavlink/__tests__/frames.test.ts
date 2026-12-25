import { expect, test } from 'vitest'

import { FrameReader, MESSAGE, writeFrame } from '../frames'

const setParam = (sequence: number, value: number) =>
  writeFrame(MESSAGE.paramSet, sequence, (payload) => payload.setFloat32(0, value, true))

const values = (reader: FrameReader, bytes: number[]) =>
  reader.push(new Uint8Array(bytes)).map(({ payload }) => payload.getFloat32(0, true))

test('frames match the MAVLink reference', () => {
  // Sent by ArduPlane 4.7.
  const heartbeat = [
    0xfd, 0x09, 0x00, 0x00, 0x4c, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x03,
    0x51, 0x03, 0x03, 0x3b, 0x70,
  ]

  const [message] = new FrameReader().push(new Uint8Array(heartbeat))

  expect(message).toMatchObject({ id: MESSAGE.heartbeat, system: 1, component: 1 })
})

test('frames are found in split and damaged data', () => {
  const reader = new FrameReader()
  const [first, second, third] = [1.5, 2.5, 3.5].map((value, i) => [...setParam(i, value)])

  expect(values(reader, [1, 2, ...first.slice(0, 7)])).toEqual([])
  second[12] ^= 0xff
  expect(values(reader, [...first.slice(7), ...second, ...third])).toEqual([1.5, 3.5])
})
