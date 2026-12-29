import { describe, expect, it } from 'vitest'

import { createFrameEncoder } from '../prores/encodeFrame'
import { readSlice } from '../prores/readSlice'
import { encodeSlice } from '../prores/slice'
import type { EncodeSlices } from '../prores/slicePool'

const SIZE = { width: 200, height: 40 }
const HEADERS = 8 + 20 + 8
/** The columns of macroblocks are divided into 8, 4 and 1. */
const SLICES = 3 * 3

const WHOLE = { left: 0, top: 0, ...SIZE }

const createPixels = () => new Uint8ClampedArray(SIZE.width * SIZE.height * 4)

/** Without threads. */
const encodeSlices: EncodeSlices = async (patch, slices) =>
  slices.map((slice) => encodeSlice(readSlice(patch, slice)))

const createEncoder = () => createFrameEncoder(SIZE, encodeSlices)

/** Returns the slices by the table of their sizes. */
function readSlices(frame: Uint8Array) {
  const view = new DataView(frame.buffer, frame.byteOffset)
  let at = HEADERS + SLICES * 2

  const slices = Array.from({ length: SLICES }, (_, i) => {
    const size = view.getUint16(HEADERS + i * 2)

    at += size

    return [...frame.slice(at - size, at)]
  })

  return { size: view.getUint32(0), end: at, slices }
}

describe('createFrameEncoder', () => {
  it('writes the sizes that the decoder goes by', async () => {
    const frame = await createEncoder().encode({ ...WHOLE, pixels: createPixels() })
    const { size, end } = readSlices(frame)

    expect(size).toBe(frame.length)
    expect(end).toBe(frame.length)
  })

  it('encodes a changed area like a new frame', async () => {
    const encoder = createEncoder()
    const before = await encoder.encode({ ...WHOLE, pixels: createPixels() })
    const area = encoder.alignArea({ left: 190, top: 35, width: 5, height: 2 })
    const patch = new Uint8ClampedArray(area.width * area.height * 4)
    const pixels = createPixels()

    // The same pixel in the last slice.
    patch.fill(255, patch.length - 4)
    pixels.fill(255, pixels.length - 4)

    const after = await encoder.encode({ ...area, pixels: patch })

    expect(area).toEqual({ left: 128, top: 32, width: 72, height: 8 })
    expect(after).toEqual(await createEncoder().encode({ ...WHOLE, pixels }))
    expect(readSlices(after).slices.slice(0, -1)).toEqual(readSlices(before).slices.slice(0, -1))
  })
})
