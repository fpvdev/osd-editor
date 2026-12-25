import { expect, test } from 'vitest'

import { readsPng } from '../haloOs'

test('PNG fonts need HaloOS 0.9.147', () => {
  expect(['0.9.147', '0.9.150', '0.10.2', '1.0'].map(readsPng)).toEqual([true, true, true, true])
  expect(['0.9.146', '0.9.97', '0.8.200', '0.9'].map(readsPng)).toEqual([
    false,
    false,
    false,
    false,
  ])
})
