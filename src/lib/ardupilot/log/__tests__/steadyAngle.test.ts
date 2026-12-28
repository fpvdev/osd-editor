import { expect, it } from 'vitest'

import { createSteadyAngle } from '../steadyAngle'

const DEGREE = Math.PI / 180

it('leaves out small turns and follows large ones', () => {
  const shaking = (time: number) => 2 * DEGREE * Math.sin(time * 7)
  // The angle jumps from a half of the turn to minus a half of it.
  const turning = (time: number) => Math.atan2(Math.sin(time), Math.cos(time))

  const range = { start: 0, end: 20, slack: 3 * DEGREE }
  const still = createSteadyAngle({ ...range, angleAt: shaking })
  const follows = createSteadyAngle({ ...range, angleAt: turning })

  expect(still(10)).toBeCloseTo(still(10.3), 5)
  expect(Math.abs(follows(10.02) - 10.02)).toBeLessThan(4 * DEGREE)
})

it('stays close to the angle in fast turns', () => {
  const rolling = (time: number) => 60 * DEGREE * Math.sin(time * 5)
  const steady = createSteadyAngle({ angleAt: rolling, start: 0, end: 20, slack: DEGREE })
  const distances = Array.from({ length: 400 }, (_, i) =>
    Math.abs(steady(i / 20) - rolling(i / 20)),
  )

  expect(Math.max(...distances)).toBeLessThan(3.01 * DEGREE)
})
