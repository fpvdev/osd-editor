const PER_SECOND = 20
/** The rest begins and ends softly over so many values on both sides. */
const REACH = 10
/** Fast changes are followed at most so many slacks behind. */
const MAX_SLACKS = 3

const WEIGHTS = Array.from(
  { length: 2 * REACH + 1 },
  (_, i) => 1 + Math.cos((Math.PI * (i - REACH)) / (REACH + 1)),
)

const TOTAL_WEIGHT = WEIGHTS.reduce((total, weight) => total + weight, 0)

const keepNear = (value: number, middle: number, distance: number) =>
  Math.min(middle + distance, Math.max(middle - distance, value))

interface SteadyOptions {
  valueAt: (time: number) => number
  start: number
  end: number
  /** Changes smaller than this are left out. */
  slack: number
  /** Where the value begins again, as angles do. The result goes on over it. */
  turn?: number
}

/** Follows a value like a pointer with some play, so that it does not shake. */
export function createSteady({ valueAt, start, end, slack, turn }: SteadyOptions) {
  const count = Math.ceil((end - start) * PER_SECOND) + 1
  const values = new Float64Array(count)
  const followed = new Float64Array(count)
  const steady = new Float64Array(count)
  const pick = (from: Float64Array, i: number) => from[Math.min(count - 1, Math.max(0, i))]

  let value = valueAt(start)
  let shown = value

  for (let i = 0; i < count; i++) {
    const change = valueAt(start + i / PER_SECOND) - value

    value += turn ? change - turn * Math.round(change / turn) : change
    shown = keepNear(shown, value, slack)
    values[i] = value
    followed[i] = shown
  }

  for (let i = 0; i < count; i++) {
    const sum = WEIGHTS.reduce(
      (total, weight, k) => total + weight * pick(followed, i + k - REACH),
      0,
    )

    steady[i] = keepNear(sum / TOTAL_WEIGHT, values[i], MAX_SLACKS * slack)
  }

  return (time: number) => {
    const place = (time - start) * PER_SECOND
    const index = Math.floor(place)
    const before = pick(steady, index)

    return before + (pick(steady, index + 1) - before) * (place - index)
  }
}
