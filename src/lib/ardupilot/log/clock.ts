import type { LogTable } from '../../log/series'
import { GPS_STATUS } from '../sensors'

export const WEEK = 7 * 24 * 3600
/** Seconds. The time of the GPS comes with a delay that is too uneven for less. */
const SHORTEST = 60
/** Clocks are not worse than this, so other results come from wrong data. */
const LARGEST_ERROR = 0.02

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length

/** How many seconds the flight controller counts in a real one. Some clocks are 0.3 % fast. */
export function clockRate({ times, numbers }: LogTable) {
  const { Status: status = [], GWk: weeks = [], GMS: milliseconds = [] } = numbers

  const points = times
    .map((time, i) => ({ time, real: weeks[i] * WEEK + milliseconds[i] / 1000, fix: status[i] }))
    .filter(({ fix }) => fix >= GPS_STATUS.fix3d)

  if (points.length < 2 || points[points.length - 1].time - points[0].time < SHORTEST) {
    return 1
  }

  const middle = mean(points.map(({ real }) => real))
  const middleTime = mean(points.map(({ time }) => time))
  let product = 0
  let square = 0

  for (const { time, real } of points) {
    product += (real - middle) * (time - middleTime)
    square += (real - middle) ** 2
  }

  const rate = product / square

  return Math.abs(rate - 1) < LARGEST_ERROR ? rate : 1
}
