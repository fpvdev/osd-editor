import { expect, it } from 'vitest'

import { FILE, FileParts, PART_LENGTH } from '../fileParts'

function answer(part: number, size: number) {
  const payload = new DataView(new ArrayBuffer(15 + PART_LENGTH))

  payload.setUint8(6, FILE.ok)
  payload.setUint8(7, size)
  payload.setUint8(8, FILE.readAll)
  payload.setUint32(11, part * PART_LENGTH, true)
  new Uint8Array(payload.buffer).fill(part + 1, 15, 15 + size)

  return payload
}

it('finds the lost parts and joins the file', () => {
  const parts = new FileParts()

  parts.receive(answer(2, 10))
  parts.receive(answer(0, PART_LENGTH))
  expect(parts.missing()).toEqual([1])
  expect(parts.isWhole).toBe(false)
  expect(parts.join()).toHaveLength(PART_LENGTH)

  parts.receive(answer(1, PART_LENGTH))
  expect(parts.isWhole).toBe(true)
  expect([...new Set(parts.join())]).toEqual([1, 2, 3])
  expect(parts.join()).toHaveLength(2 * PART_LENGTH + 10)
})
