import { describe, expect, it } from 'vitest'

import { largestCrop, readCrop, resizeCrop, writeCrop, type CropHandle } from '../crop'
import { layoutFrame } from '../frame'

const CORNERS: CropHandle[] = [
  { x: -1, y: -1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: 1, y: 1 },
]

const STEPS = [-2, -0.3, 0.05, 0.4, 2]

describe('resizeCrop', () => {
  it('keeps the ratio, the opposite corner and the edges of the video', () => {
    const ratio = 0.42
    const crop = largestCrop(ratio)

    for (const handle of CORNERS) {
      for (const x of STEPS) {
        const next = resizeCrop(crop, handle, [x, x / 2], ratio)

        expect(next.width / next.height).toBeCloseTo(ratio)
        expect(readCrop(writeCrop(next))).toEqual(next)

        if (handle.x < 0) {
          expect(next.left + next.width).toBeCloseTo(crop.left + crop.width)
        } else {
          expect(next.left).toBe(crop.left)
        }
      }
    }
  })

  it('moves only the dragged edge without a ratio', () => {
    const crop = { left: 0.2, top: 0.2, width: 0.5, height: 0.5 }
    const next = resizeCrop(crop, { x: 1, y: 0 }, [0.1, 0.3], null)

    expect(next).toEqual({ ...crop, width: 0.6 })
  })
})

describe('layoutFrame', () => {
  it('shows only the crop, with the whole OSD in it', () => {
    const crop = { left: 0.5, top: 0.25, width: 0.25, height: 0.5 }
    const size = { width: 4000, height: 3000 }
    const { aspect, video, picture } = layoutFrame({ id: 'crop', size, margin: 0, crop })

    expect(aspect).toBeCloseTo(1000 / 1500)
    expect(video).toEqual({ left: -2, top: -0.5, width: 4, height: 2 })
    expect(picture.left).toBe(0)
    expect(picture.width).toBe(1)
  })
})
