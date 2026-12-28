/** How fast the camera rolls at a second of the video, in radians per second. */
export interface Roll {
  time: number
  speed: number
}

/** How many speeds of the log are compared in a second. */
export const PER_SECOND = 50
/** Cameras do not turn faster, so such values are mistakes. */
const MAX_SPEED = 8
/** Without turns there is nothing to compare. In radians per second. */
const MIN_SPEED = 0.03
/** How many times stronger one of the motions can be. Lenses change the angles a little. */
const MAX_RATIO = 2
/** Other starts closer than this are the same match, in seconds. */
const NEAR = 1

const MIN_SCORE = 0.6
const MIN_LEAD = 0.15

export interface LogMotion {
  /** The time of the first speed. */
  start: number
  speeds: Float32Array
}

/** Rolls as they are compared: without mistakes and a constant turn. Null when they are too weak. */
function prepare(rolls: Roll[], rate: number) {
  const known = rolls.filter(({ speed }) => Math.abs(speed) < MAX_SPEED)
  const mean = known.reduce((sum, { speed }) => sum + speed, 0) / known.length
  const moves = known.map(({ speed }) => speed - mean)
  const average = Math.sqrt(moves.reduce((sum, move) => sum + move * move, 0) / moves.length)

  return known.length > 0 && average > MIN_SPEED
    ? { moves, places: known.map(({ time }) => Math.round(time * rate * PER_SECOND)) }
    : null
}

type Prepared = NonNullable<ReturnType<typeof prepare>>

/** Counts how alike the motions are for a range of places of the video in the log, up to 1. */
function compareAll({ places, moves }: Prepared, speeds: Float32Array, from: number, to: number) {
  const strength = moves.reduce((sum, move) => sum + move * move, 0)
  const first = Math.max(from, -Math.min(...places))
  const last = Math.min(to, speeds.length - 1 - Math.max(...places))
  const scores: number[] = []

  for (let shift = first; shift <= last; shift++) {
    let sum = 0
    let squares = 0
    let product = 0

    for (let i = 0; i < places.length; i++) {
      const speed = speeds[places[i] + shift]

      sum += speed
      squares += speed * speed
      product += speed * moves[i]
    }

    const logStrength = squares - (sum * sum) / places.length
    const ratio = Math.sqrt(logStrength / strength)
    const isAlike = ratio < MAX_RATIO && ratio > 1 / MAX_RATIO

    scores.push(isAlike ? product / Math.sqrt(logStrength * strength) : 0)
  }

  return { first, scores }
}

const indexOfBest = (scores: number[]) =>
  scores.reduce((found, score, i) => (score > scores[found] ? i : found), 0)

/**
 * Finds the time of the log when the video begins, or null when no time is clearly the best one.
 * The rate is how many seconds of the log are in one of the video.
 */
export function findStart(rolls: Roll[], log: LogMotion, rate: number) {
  const prepared = prepare(rolls, rate)

  if (!prepared) {
    return null
  }

  const { first, scores } = compareAll(prepared, log.speeds, -Infinity, Infinity)
  const best = indexOfBest(scores)
  const others = scores.filter((_, i) => Math.abs(i - best) > NEAR * PER_SECOND)
  const lead = scores[best] - others.reduce((highest, score) => Math.max(highest, score), 0)

  return scores[best] > MIN_SCORE && lead > MIN_LEAD
    ? { start: log.start + (first + best) / PER_SECOND, score: scores[best] }
    : null
}

/** Finds the start again, but only close to a known one. */
export function findNear(rolls: Roll[], log: LogMotion, rate: number, start: number) {
  const prepared = prepare(rolls, rate)

  if (!prepared) {
    return null
  }

  const middle = Math.round((start - log.start) * PER_SECOND)
  const reach = NEAR * PER_SECOND
  const { first, scores } = compareAll(prepared, log.speeds, middle - reach, middle + reach)
  const best = indexOfBest(scores)

  return scores[best] > MIN_SCORE ? log.start + (first + best) / PER_SECOND : null
}
