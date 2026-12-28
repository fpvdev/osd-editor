/*
 * Writes frames of Apple ProRes 4444, which is what video editors take for pictures with a
 * transparent background. The format is described in SMPTE RDD 36.
 */
import { bytesOf, joinBytes, letters, u16, u32, u8 } from '../boxes'
import type { Rect, Size } from '../frame'

import { encodeSlice, MACROBLOCK } from './slice'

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

/** The limits of video levels with 10 bits, where 512 is in the middle. */
const BLACK = 64 - 512
const LUMA_RANGE = 876
const COLOR_RANGE = 896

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

/** Converts pixels to brightness and colors of BT.709. Outside of the picture they are clear. */
function readSlice(
  pixels: Uint8ClampedArray,
  size: Size,
  left: number,
  top: number,
  count: number,
) {
  const width = count * MACROBLOCK
  const planes = [0, 1, 2].map(() => new Float32Array(width * MACROBLOCK))
  const alpha = new Uint8Array(width * MACROBLOCK)
  const [luma, blue, red] = planes

  luma.fill(BLACK)

  for (let y = 0; y < Math.min(MACROBLOCK, size.height - top); y++) {
    for (let x = 0; x < Math.min(width, size.width - left); x++) {
      const from = ((top + y) * size.width + left + x) * 4
      const to = y * width + x

      if (pixels[from + 3] === 0) {
        continue
      }

      const r = pixels[from] / 255
      const g = pixels[from + 1] / 255
      const b = pixels[from + 2] / 255
      const brightness = 0.2126 * r + 0.7152 * g + 0.0722 * b

      luma[to] = BLACK + LUMA_RANGE * brightness
      blue[to] = (COLOR_RANGE * (b - brightness)) / 1.8556
      red[to] = (COLOR_RANGE * (r - brightness)) / 1.5748
      alpha[to] = pixels[from + 3]
    }
  }

  return { macroblocks: count, planes, alpha }
}

interface Slice {
  left: number
  top: number
  macroblocks: number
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

/** The pixels of an area of the picture. */
export interface Patch extends Rect {
  pixels: Uint8ClampedArray
}

/** Encodes a picture that changes little by little. Only slices that have changed are encoded. */
export function createFrameEncoder(size: Size) {
  const { width, height } = size
  const slices: Slice[] = []

  for (let top = 0; top < height; top += MACROBLOCK) {
    let left = 0

    for (const macroblocks of sliceWidths(Math.ceil(width / MACROBLOCK))) {
      slices.push({ left, top, macroblocks })
      left += macroblocks * MACROBLOCK
    }
  }

  const picture = new Uint8ClampedArray(width * height * 4)
  const shown = new Uint32Array(picture.buffer)
  const encoded: Uint8Array[] = []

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

    encode: (patch: Patch) => {
      const pixels = new Uint32Array(patch.pixels.buffer, patch.pixels.byteOffset)

      for (const [i, slice] of slices.entries()) {
        const hasChanged = isInside(slice, patch) && copySlice(slice, patch, pixels)

        if (hasChanged || !encoded[i]) {
          encoded[i] = encodeSlice(
            readSlice(picture, size, slice.left, slice.top, slice.macroblocks),
          )
        }
      }

      return joinFrame(size, encoded)
    },
  }
}
