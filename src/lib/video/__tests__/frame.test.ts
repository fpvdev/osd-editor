import { expect, test } from 'vitest'

import { joinTouching, type Rect } from '../frame'

const rect = (left: number, top: number, width = 1, height = 1): Rect => ({
  left,
  top,
  width,
  height,
})

test('joins rectangles that touch, also through one that comes later', () => {
  const rects = [rect(0, 0), rect(2, 0), rect(6, 0), rect(1, 0), rect(6, 4)]

  expect(joinTouching(rects)).toEqual([rect(6, 0), rect(0, 0, 3), rect(6, 4)])
})
