import { describe, expect, it } from 'vitest'

import { findStart, PER_SECOND } from '../findStart'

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

const film = (speedOf: (time: number) => number) =>
  Array.from({ length: 16 * 30 }, (_, i) => ({ time: i / 30, speed: speedOf(i / 30) }))

describe('findStart', () => {
  it('finds the video in the log', () => {
    const rolls = film((time) => 0.8 * speedAt(187 + time))

    expect(findStart(rolls, log, 1)).toBeCloseTo(187, 1)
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
