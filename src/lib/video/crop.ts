import { place, type Rect } from './frame'

/** The smallest side, as a part of the video. */
const MIN_SIDE = 0.1
const ROUNDING = 1e-6

/** Which edges are dragged: -1 is left or top, 1 is right or bottom. */
export interface CropHandle {
  x: -1 | 0 | 1
  y: -1 | 0 | 1
}

export const FIRST_CROP: Rect = { left: 0.1, top: 0.1, width: 0.8, height: 0.8 }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** The largest crop in the middle. The ratio compares parts of the video, not pixels. */
export const largestCrop = (ratio: number) => place(ratio, 1)

export const moveCrop = (crop: Rect, x: number, y: number): Rect => ({
  ...crop,
  left: clamp(crop.left + x, 0, 1 - crop.width),
  top: clamp(crop.top + y, 0, 1 - crop.height),
})

interface Side {
  start: number
  length: number
}

/** How long a side becomes when one of its ends is dragged, and how long it can be. */
function dragSide({ start, length }: Side, direction: number, step: number) {
  const max = direction < 0 ? start + length : 1 - start

  return { max, length: clamp(length + direction * step, MIN_SIDE, max) }
}

const startOf = (side: Side, direction: number, length: number) =>
  direction < 0 ? side.start + side.length - length : side.start

/** Drags an edge or a corner. With a ratio only corners can be dragged. */
export function resizeCrop(
  crop: Rect,
  handle: CropHandle,
  [x, y]: [number, number],
  ratio: number | null,
): Rect {
  const across = { start: crop.left, length: crop.width }
  const down = { start: crop.top, length: crop.height }
  const newAcross = dragSide(across, handle.x, x)
  const newDown = dragSide(down, handle.y, y)
  let width = newAcross.length
  let height = newDown.length

  if (ratio !== null) {
    const min = Math.max(MIN_SIDE, MIN_SIDE * ratio)
    const max = Math.min(newAcross.max, newDown.max * ratio)

    width = clamp(Math.max(width, height * ratio), min, max)
    height = width / ratio
  }

  return {
    left: startOf(across, handle.x, width),
    top: startOf(down, handle.y, height),
    width,
    height,
  }
}

export const writeCrop = ({ left, top, width, height }: Rect) =>
  [left, top, width, height].join(' ')

export function readCrop(text: string | null): Rect | null {
  const [left, top, width, height] = (text ?? '').split(' ').map(Number)

  const isInside =
    left >= 0 &&
    top >= 0 &&
    width > 0 &&
    height > 0 &&
    left + width <= 1 + ROUNDING &&
    top + height <= 1 + ROUNDING

  return isInside ? { left, top, width, height } : null
}
