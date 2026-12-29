import { expect, it, vi } from 'vitest'

import { readVectorTile, trace } from '../vectorTile'

const NUMBER = 0
const BYTES = 2

const field = (id: number, bytes: number[]) => [(id << 3) | BYTES, bytes.length, ...bytes]
const text = (value: string) => [...new TextEncoder().encode(value)]

it('reads the shapes of a layer and their texts', () => {
  const move = [(1 << 3) | 1, 10, 20]
  // The second number needs two bytes, and the third one is negative.
  const lines = [(2 << 3) | 2, 0x90, 0x03, 9, 0, 40]
  const close = [(1 << 3) | 7]

  const layer = [
    ...field(1, text('water')),
    ...field(2, [
      ...field(2, [0, 1, 1, 0]),
      ...[(3 << 3) | NUMBER, 3],
      ...field(4, [...move, ...lines, ...close]),
    ]),
    ...field(3, text('class')),
    ...field(3, text('id')),
    // A number, which is left out.
    ...field(4, [(5 << 3) | NUMBER, 7]),
    ...field(4, field(1, text('lake'))),
  ]

  const [feature] = readVectorTile(new Uint8Array(field(3, layer)))

  expect(feature).toMatchObject({ layer: 'water', shape: 'polygon' })
  expect([...feature.texts]).toEqual([['class', 'lake']])

  const path = { moveTo: vi.fn(), lineTo: vi.fn(), closePath: vi.fn() }

  trace(feature, path)

  expect(path.moveTo.mock.calls).toEqual([[5, 10]])
  expect(path.lineTo.mock.calls).toEqual([
    [205, 5],
    [205, 25],
  ])
  expect(path.closePath).toHaveBeenCalledOnce()
})
