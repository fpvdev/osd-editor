import { carry, STEP } from '../../log/carry'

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
export const countStatistics = (start: number, end: number, momentAt: (time: number) => Moment) =>
  carry(start, end, NOTHING, (counted, time) => {
    const moment = momentAt(time)

    if (!moment.isArmed) {
      return counted
    }

    const speed = moment.speed < MIN_SPEED ? 0 : moment.speed

    return {
      distance: counted.distance + speed * STEP,
      maxSpeed: Math.max(counted.maxSpeed, speed),
      maxDistance: Math.max(counted.maxDistance, moment.homeDistance),
      maxAltitude: Math.max(counted.maxAltitude, moment.altitude),
      maxCurrent: Math.max(counted.maxCurrent, moment.current),
    }
  })
