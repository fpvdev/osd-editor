import type { Rect } from '../frame'

import { MACROBLOCK, type SlicePixels } from './slice'

/** The limits of video levels with 10 bits, where 512 is in the middle. */
const BLACK = 64 - 512
const LUMA_RANGE = 876
const COLOR_RANGE = 896

/** The pixels of an area of the picture. */
export interface Patch extends Rect {
  pixels: Uint8ClampedArray
}

/** Where a slice is in the picture. */
export interface Slice {
  left: number
  top: number
  macroblocks: number
}

/** Converts pixels to brightness and colors of BT.709. Outside of the picture they are clear. */
export function readSlice(patch: Patch, slice: Slice): SlicePixels {
  const { pixels } = patch
  const { macroblocks } = slice
  const left = slice.left - patch.left
  const top = slice.top - patch.top
  const width = macroblocks * MACROBLOCK
  const planes = [0, 1, 2].map(() => new Float32Array(width * MACROBLOCK))
  const alpha = new Uint8Array(width * MACROBLOCK)
  const [luma, blue, red] = planes

  luma.fill(BLACK)

  for (let y = 0; y < Math.min(MACROBLOCK, patch.height - top); y++) {
    for (let x = 0; x < Math.min(width, patch.width - left); x++) {
      const from = ((top + y) * patch.width + left + x) * 4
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

  return { macroblocks, planes, alpha }
}
