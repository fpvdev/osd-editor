/*
 * Writes frames of Apple ProRes 4444, which is what video editors take for pictures with a
 * transparent background. The format is described in SMPTE RDD 36.
 */
import { bytesOf, joinBytes, letters, u16, u32, u8 } from '../boxes'
import type { Rect, Size } from '../frame'

import type { Patch, Slice } from './readSlice'
import { MACROBLOCK } from './slice'
import type { EncodeSlices } from './slicePool'

/** Macroblocks in a slice. The end of a row has shorter ones. */
const LONGEST_SLICE = 8
const LONGEST_SLICE_POWER = 3

const FRAME_HEADER = 20
const PICTURE_HEADER = 8
/** Version 1 has the full colors and alpha. */
const VERSION = 1
const FULL_COLORS = 3 << 6
const BT709 = 1
const ALPHA_8_BITS = 1

function sliceWidths(columns: number) {
  const widths: number[] = []

  for (let left = columns, width = LONGEST_SLICE; left > 0;) {
    if (width > left) {
      width /= 2
      continue
    }

    widths.push(width)
    left -= width
  }

  return widths
}

function joinFrame({ width, height }: Size, slices: Uint8Array[]) {
  const sizes = new DataView(new ArrayBuffer(slices.length * 2))
  const dataSize = slices.reduce((sum, { length }) => sum + length, 0)
  const pictureSize = PICTURE_HEADER + sizes.byteLength + dataSize

  slices.forEach(({ length }, i) => sizes.setUint16(i * 2, length))

  return joinBytes([
    u32(8 + FRAME_HEADER + pictureSize),
    letters('icpf'),
    u16(FRAME_HEADER, VERSION),
    letters('fpvd'),
    u16(width, height),
    u8(FULL_COLORS, 0, BT709, BT709, BT709, ALPHA_8_BITS, 0, 0),
    u8(PICTURE_HEADER << 3),
    u32(pictureSize),
    u16(slices.length),
    u8(LONGEST_SLICE_POWER << 4),
    bytesOf(sizes),
    ...slices,
  ])
}

/** Encodes a picture that changes little by little. Only slices that have changed are encoded. */
export function createFrameEncoder(size: Size, encodeSlices: EncodeSlices) {
  const { width, height } = size
  const slices: Slice[] = []

  for (let top = 0; top < height; top += MACROBLOCK) {
    let left = 0

    for (const macroblocks of sliceWidths(Math.ceil(width / MACROBLOCK))) {
      slices.push({ left, top, macroblocks })
      left += macroblocks * MACROBLOCK
    }
  }

  const shown = new Uint32Array(width * height)
  const encoded: Uint8Array[] = []
  let isFirst = true
  let previous: Promise<unknown> = Promise.resolve()

  /** Copies the pixels of a slice from the patch and tells whether they are new. */
  const copySlice = ({ left, top, macroblocks }: Slice, patch: Patch, pixels: Uint32Array) => {
    const right = Math.min(width, left + macroblocks * MACROBLOCK)
    const bottom = Math.min(height, top + MACROBLOCK)
    let hasChanged = false

    for (let y = top; y < bottom; y++) {
      const start = (y - patch.top) * patch.width - patch.left

      for (let x = left; x < right; x++) {
        const pixel = pixels[start + x]

        if (shown[y * width + x] !== pixel) {
          shown[y * width + x] = pixel
          hasChanged = true
        }
      }
    }

    return hasChanged
  }

  const isInside = ({ left, top }: Slice, patch: Patch) =>
    left >= patch.left &&
    left < patch.left + patch.width &&
    top >= patch.top &&
    top < patch.top + patch.height

  return {
    /** Extends an area to the edges of slices, as a patch has to consist of whole slices. */
    alignArea: ({ left, top, width: areaWidth, height: areaHeight }: Rect): Rect => {
      const slice = LONGEST_SLICE * MACROBLOCK
      const alignedLeft = Math.floor(left / slice) * slice
      const alignedTop = Math.floor(top / MACROBLOCK) * MACROBLOCK
      const right = Math.ceil((left + areaWidth) / slice) * slice
      const bottom = Math.ceil((top + areaHeight) / MACROBLOCK) * MACROBLOCK

      return {
        left: alignedLeft,
        top: alignedTop,
        width: Math.min(width, right) - alignedLeft,
        height: Math.min(height, bottom) - alignedTop,
      }
    },

    /** Gives the frames in the order of the patches. Takes the pixels away from the patch. */
    encode: (patch: Patch): Promise<Uint8Array> => {
      const pixels = new Uint32Array(patch.pixels.buffer, patch.pixels.byteOffset)

      const changed = [...slices.keys()].filter((i) => {
        const hasChanged = isInside(slices[i], patch) && copySlice(slices[i], patch, pixels)

        return hasChanged || isFirst
      })

      const parts = encodeSlices(
        patch,
        changed.map((i) => slices[i]),
      )

      const frame = Promise.all([parts, previous]).then(([newSlices]) => {
        changed.forEach((i, part) => (encoded[i] = newSlices[part]))

        return joinFrame(size, encoded)
      })

      isFirst = false
      previous = frame
      // After an error nobody waits for the rest.
      frame.catch(() => {})

      return frame
    },
  }
}
