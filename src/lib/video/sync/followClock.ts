import { findNear, findStart, type LogMotion, type Roll } from './findStart'

/** Clocks do not go further apart in a second. */
const MAX_DRIFT = 0.01

/** Seconds of the video that are compared at once to see how the clocks go. */
const PART_SECONDS = 8
const MIN_PARTS = 3
/** Parts that are further from the others are mistakes, in seconds. */
const TOLERANCE = 0.12
/** A smaller difference between the parts cannot be told from the errors of the search. */
const MIN_DIFFERENCE = 0.1
/** Between close parts the errors look like a drift, so they must span this part of the turns. */
const MIN_SPAN = 0.5

export interface Place {
  /** The time of the log when the video begins. */
  start: number
  /** By which part the clock of the log is faster than expected. */
  drift: number
}

export type FoundPlace = Place & { motion: LogMotion }

/** Where the video would begin if the clocks were equal, by the turns at one time of it. */
interface Point {
  time: number
  start: number
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

const median = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

const timeOf = (rolls: Roll[]) => mean(rolls.map(({ time }) => time))

function splitParts(rolls: Roll[]) {
  const parts: Roll[][] = []

  for (const roll of rolls.toSorted((a, b) => a.time - b.time)) {
    const part = parts.at(-1)

    if (part && roll.time - part[0].time < PART_SECONDS) {
      part.push(roll)
    } else {
      parts.push([roll])
    }
  }

  return parts
}

/** Tells which times are far enough from each other to measure a drift. */
function spanChecker(rolls: Roll[]) {
  const times = rolls.map(({ time }) => time)
  const [first, last] = times.reduce(
    ([from, to], time) => [Math.min(from, time), Math.max(to, time)],
    [Infinity, -Infinity],
  )

  return (from: number, to: number) => Math.abs(to - from) >= (last - first) * MIN_SPAN
}

/** A line through most of the points. The others do not change it. */
function fitLine(points: Point[]) {
  const slopes = points.flatMap((a, i) =>
    points.slice(i + 1).map((b) => (b.start - a.start) / (b.time - a.time)),
  )

  const slope = median(slopes)
  const start = median(points.map((point) => point.start - point.time * slope))

  const kept = points.filter(
    (point) => Math.abs(point.start - start - point.time * slope) < TOLERANCE,
  )

  const time = mean(kept.map((point) => point.time))
  const middle = mean(kept.map((point) => point.start))
  const product = mean(kept.map((point) => (point.time - time) * (point.start - middle)))
  const exactSlope = product / mean(kept.map((point) => (point.time - time) ** 2))

  return { kept, slope: exactSlope, start: middle - time * exactSlope }
}

interface SearchOptions {
  rolls: Roll[]
  /** What the log says. The angle of the camera is not known, so there is one for each. */
  motions: LogMotion[]
  /** Seconds of the log in one of the video. */
  rate: number
}

/** Finds the motion that fits best. */
function findBest({ rolls, motions, rate }: SearchOptions) {
  const found = motions.flatMap((motion) => {
    const start = findStart(rolls, motion, rate)

    return start ? [{ ...start, motion }] : []
  })

  return found.toSorted((a, b) => b.score - a.score)[0] ?? null
}

/**
 * Finds the place of the video in the log. When the clocks go apart too much to compare all turns
 * at once, two parts that agree are enough.
 */
export function findPlace(options: SearchOptions): FoundPlace | null {
  const whole = findBest(options)

  if (whole) {
    return { start: whole.start, drift: 0, motion: whole.motion }
  }

  const parts = splitParts(options.rolls).flatMap((rolls) => {
    const best = findBest({ ...options, rolls })

    return best ? [{ ...best, time: timeOf(rolls) }] : []
  })

  const isFar = spanChecker(options.rolls)

  const pairs = parts.flatMap((a, i) =>
    parts.slice(i + 1).flatMap((b) => {
      const difference = b.start - a.start
      const measured = difference / (b.time - a.time)

      if (Math.abs(measured) > MAX_DRIFT * options.rate) {
        return []
      }

      const isDrift = Math.abs(difference) >= MIN_DIFFERENCE && isFar(a.time, b.time)
      const slope = isDrift ? measured : 0

      return {
        start: mean([a.start - a.time * slope, b.start - b.time * slope]),
        drift: slope / options.rate,
        motion: a.score > b.score ? a.motion : b.motion,
        score: a.score + b.score,
      }
    }),
  )

  return pairs.toSorted((a, b) => b.score - a.score)[0] ?? null
}

/** Measures how the clocks go apart, by where each part of the video is in the log. */
export function followClock(
  { start, drift, motion }: FoundPlace,
  { rolls, rate }: SearchOptions,
): Place {
  const points = splitParts(rolls).flatMap((part): Point[] => {
    const found = findNear(part, motion, rate * (1 + drift), start)

    return found === null ? [] : [{ time: timeOf(part), start: found }]
  })

  const { kept, ...line } = fitLine(points)
  const exactDrift = drift + line.slope / rate

  const isClear =
    kept.length >= MIN_PARTS &&
    kept.length > points.length / 2 &&
    spanChecker(rolls)(kept[0].time, kept[kept.length - 1].time)

  if (!isClear || Math.abs(exactDrift) > MAX_DRIFT) {
    return { start, drift }
  }

  const seconds = kept[kept.length - 1].time - kept[0].time

  if (Math.abs(exactDrift * seconds) >= MIN_DIFFERENCE) {
    return { start: line.start, drift: exactDrift }
  }

  // The start was found with the drift, so without it the places of the parts are other ones.
  return drift === 0
    ? { start, drift }
    : { start: mean(kept.map((point) => point.start + point.time * drift * rate)), drift: 0 }
}
