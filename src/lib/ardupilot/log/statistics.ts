import { indexAt } from './series'

/** ArduPilot updates its statistics this often. */
const STEP = 0.1
/** Slower movement is noise of the GPS. */
const MIN_SPEED = 0.178

export interface Moment {
  isArmed: boolean
  speed: number
  homeDistance: number
  altitude: number
  current: number
}

export interface Statistics {
  distance: number
  maxSpeed: number
  maxDistance: number
  maxAltitude: number
  maxCurrent: number
}

const NOTHING: Statistics = {
  distance: 0,
  maxSpeed: 0,
  maxDistance: 0,
  maxAltitude: 0,
  maxCurrent: 0,
}

/** Counts the statistics for the whole flight, as update_stats() of AP_OSD.cpp does. */
export function countStatistics(start: number, end: number, momentAt: (time: number) => Moment) {
  const times: number[] = []
  const counted: Statistics[] = []
  let current = NOTHING

  for (let i = 0; start + i * STEP <= end; i++) {
    const time = start + i * STEP
    const moment = momentAt(time)

    if (moment.isArmed) {
      const speed = moment.speed < MIN_SPEED ? 0 : moment.speed

      current = {
        distance: current.distance + speed * STEP,
        maxSpeed: Math.max(current.maxSpeed, speed),
        maxDistance: Math.max(current.maxDistance, moment.homeDistance),
        maxAltitude: Math.max(current.maxAltitude, moment.altitude),
        maxCurrent: Math.max(current.maxCurrent, moment.current),
      }
    }

    times.push(time)
    counted.push(current)
  }

  return (time: number) => counted[indexAt(times, time)] ?? NOTHING
}
