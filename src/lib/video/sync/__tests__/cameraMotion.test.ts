import { expect, it } from 'vitest'

import { letters } from '../../boxes'
import { readCameraRolls } from '../cameraMotion'

const SERIAL = letters('TEST0123456789')
const TIMESCALE = 1000
const DURATION = 100
const BYTES = 2

function writeNumber(value: number): number[] {
  return value < 128 ? [value] : [(value % 128) + 128, ...writeNumber(Math.floor(value / 128))]
}

/** Puts the content into messages inside of each other. */
const write = (path: number[], content: number[]) =>
  path.reduceRight(
    (inner, id) => [id * 8 + BYTES, ...writeNumber(inner.length), ...inner].flat(),
    content,
  )

/** Mixes an attitude with the serial number, as DJI does it. */
function writeAttitude(roll: number) {
  const view = new DataView(new ArrayBuffer(16))

  view.setFloat32(0, Math.cos(roll / 2), true)
  view.setFloat32(4, Math.sin(roll / 2), true)
  SERIAL.forEach((letter, i) => view.setUint8(i, view.getUint8(i) ^ letter))

  // The numbers of the fields are over 15, so their keys take two bytes.
  const numbers = [0, 4, 8, 12].flatMap((at) => writeNumber(view.getUint32(at, true)))
  const list = write([1], numbers)

  return write([3, 2], [...writeNumber(16 * 8 + BYTES), ...writeNumber(list.length), ...list])
}

it('reads the rolls of the camera', async () => {
  const packets = [0, 0.1, 0.3].map((roll, i) => [
    ...(i === 0 ? write([2, 2, 3, 1], SERIAL) : []),
    ...writeAttitude(roll),
  ])

  const samples = packets.map(({ length }, i) => ({
    offset: packets.slice(0, i).flat().length,
    size: length,
    time: i * DURATION,
    duration: DURATION,
    isKey: true,
  }))

  const rolls = await readCameraRolls(
    new Blob([new Uint8Array(packets.flat())]),
    { timescale: TIMESCALE, samples },
    new AbortController().signal,
  )

  expect(rolls.map(({ time }) => time)).toEqual([expect.closeTo(0.05), expect.closeTo(0.15)])
  expect(rolls.map(({ speed }) => speed)).toEqual([expect.closeTo(1), expect.closeTo(2)])
})
