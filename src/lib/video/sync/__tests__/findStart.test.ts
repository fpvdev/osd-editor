import { describe, expect, it } from 'vitest'

import { findStart, PER_SECOND } from '../findStart'
import { findPlace, followClock } from '../followClock'

const LOG_START = 100
const LOG_SECONDS = 300

/** Turns without a pattern, as in a real flight. */
function turnAt(step: number) {
  const noise = Math.sin(step * 127.1) * 43758.5453

  return (noise - Math.floor(noise)) * 2 - 1
}

function speedAt(time: number) {
  const step = Math.floor(time * 2)
  const part = time * 2 - step

  return turnAt(step) * (1 - part) + turnAt(step + 1) * part
}

const log = {
  start: LOG_START,
  speeds: Float32Array.from({ length: LOG_SECONDS * PER_SECOND }, (_, i) =>
    speedAt(LOG_START + i / PER_SECOND),
  ),
}

const film = (speedOf: (time: number) => number, seconds = 16) =>
  Array.from({ length: seconds * 30 }, (_, i) => ({ time: i / 30, speed: speedOf(i / 30) }))

describe('findStart', () => {
  it('finds the video in the log', () => {
    const rolls = film((time) => 0.8 * speedAt(187 + time))

    expect(findStart(rolls, log, 1)?.start).toBeCloseTo(187, 1)
  })

  it('finds nothing when the camera does not turn', () => {
    const rolls = film((time) => 0.01 * speedAt(187 + time))

    expect(findStart(rolls, log, 1)).toBeNull()
  })

  it('finds nothing when the motion is not in the log', () => {
    const rolls = film((time) => Math.sin(time * 5) * Math.sin(time * 0.7))

    expect(findStart(rolls, log, 1)).toBeNull()
  })
})

describe('followClock', () => {
  it.each([0, 0.003, -0.008])('measures that the clocks go apart by %d', (drift) => {
    const rolls = film((time) => speedAt(120 + time * (1 + drift)), 160)
    const search = { rolls, motions: [log], rate: 1 }
    const place = followClock(findPlace(search)!, search)

    expect(place.start).toBeCloseTo(120, 1)
    expect(place.drift).toBeCloseTo(drift, 3)
  })

  it('moves the start back when the clocks turn out to be equal', () => {
    const rolls = film((time) => speedAt(120 + time), 160)
    const wrong = { start: 120.6, drift: -0.006, motion: log }
    const place = followClock(wrong, { rolls, motions: [log], rate: 1 })

    expect(place.start).toBeCloseTo(120, 1)
    expect(place.drift).toBe(0)
  })

  it('does not trust a drift between close parts', () => {
    const turns = film((time) => speedAt(120 + time + (time - 76) * 0.006), 160)
    const rolls = turns.map((roll) =>
      Math.abs(roll.time - 76) < 20 ? roll : { ...roll, speed: 0 },
    )
    const place = followClock(
      { start: 120, drift: 0, motion: log },
      { rolls, motions: [log], rate: 1 },
    )

    expect(place).toEqual({ start: 120, drift: 0 })
  })
})
