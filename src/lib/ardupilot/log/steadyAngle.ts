const PER_SECOND = 20
/** The rest begins and ends softly over so many values on both sides. */
const REACH = 10
/** Fast turns are followed at most so many slacks behind. */
const MAX_SLACKS = 3

const TURN = 2 * Math.PI

const WEIGHTS = Array.from(
  { length: 2 * REACH + 1 },
  (_, i) => 1 + Math.cos((Math.PI * (i - REACH)) / (REACH + 1)),
)

const TOTAL_WEIGHT = WEIGHTS.reduce((total, weight) => total + weight, 0)

const keepNear = (value: number, middle: number, distance: number) =>
  Math.min(middle + distance, Math.max(middle - distance, value))

interface SteadyAngleOptions {
  /** Radians. */
  angleAt: (time: number) => number
  start: number
  end: number
  /** Turns smaller than this are left out. In radians. */
  slack: number
}

/** Follows an angle like a pointer with some play, so that it does not shake. */
export function createSteadyAngle({ angleAt, start, end, slack }: SteadyAngleOptions) {
  const count = Math.ceil((end - start) * PER_SECOND) + 1
  const angles = new Float64Array(count)
  const followed = new Float64Array(count)
  const steady = new Float64Array(count)
  const valueOf = (values: Float64Array, i: number) => values[Math.min(count - 1, Math.max(0, i))]

  let angle = angleAt(start)
  let shown = angle

  for (let i = 0; i < count; i++) {
    const change = angleAt(start + i / PER_SECOND) - angle

    // The angle goes on over the full turn.
    angle += change - TURN * Math.round(change / TURN)
    shown = keepNear(shown, angle, slack)
    angles[i] = angle
    followed[i] = shown
  }

  for (let i = 0; i < count; i++) {
    const sum = WEIGHTS.reduce(
      (total, weight, k) => total + weight * valueOf(followed, i + k - REACH),
      0,
    )

    steady[i] = keepNear(sum / TOTAL_WEIGHT, angles[i], MAX_SLACKS * slack)
  }

  return (time: number) => {
    const place = (time - start) * PER_SECOND
    const index = Math.floor(place)
    const before = valueOf(steady, index)

    return before + (valueOf(steady, index + 1) - before) * (place - index)
  }
}
