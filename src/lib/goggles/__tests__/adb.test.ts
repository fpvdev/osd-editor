import { expect, test } from 'vitest'

import { isAtLeast } from '../adb'

test('versions are compared by their numbers', () => {
  const isNew = (version: string) => isAtLeast(version, '0.9.147')

  expect(['0.9.147', '0.9.150', '0.10.2', '1.0'].map(isNew)).toEqual([true, true, true, true])
  expect(['0.9.146', '0.9.97', '0.8.200', '0.9'].map(isNew)).toEqual([false, false, false, false])
})
