import { clamp } from '../numbers'

import type { FlightLog, Mission } from './flightLog'
import { metersBetween, type Meters, type Place } from './location'
import type { Positions } from './positions'
import { smoothAngleAt, type Series } from './series'

/** A part of the log, in its time. */
export interface LogSpan {
  from: number
  to: number
}

/** The path over the ground in a part of the log, in meters from its start. */
export interface FlightPath {
  points: (Meters & { time: number })[]
  home: Meters | null
  waypoints: (Meters & { number: number })[]
  /** Before and after the part it is one of the ends of the path. */
  pointAt: (time: number) => Meters
  placeAt: (time: number) => Place
}

/** Leaves out the time before and after the flights, when the GPS only drifts. */
export function flownSpan({ flights }: Pick<FlightLog, 'flights'>, { from, to }: LogSpan): LogSpan {
  const flown = flights.filter(({ armed, disarmed }) => armed < to && disarmed > from)

  if (flown.length === 0) {
    return { from, to }
  }

  return {
    from: Math.max(from, flown[0].armed),
    to: Math.min(to, flown[flown.length - 1].disarmed),
  }
}

export function readPath(
  positions: Positions,
  missions: Mission[],
  { from, to }: LogSpan,
): FlightPath {
  const { times, placeAt, homeAt } = positions
  const start = placeAt(from)
  const home = homeAt(to)
  const mission = missions.findLast(({ time }) => time <= to)
  const toMeters = (place: Place) => metersBetween(start, place)
  const inside = [from, ...times.filter((time) => time > from && time < to), to]

  return {
    points: inside.map((time) => ({ ...toMeters(placeAt(time)), time })),
    home: home && toMeters(home),
    waypoints: (mission?.waypoints ?? []).map((waypoint) => ({
      ...toMeters(waypoint),
      number: waypoint.number,
    })),
    pointAt: (time) => toMeters(placeAt(clamp(time, from, to))),
    placeAt: (time) => placeAt(clamp(time, from, to)),
  }
}

/** Seconds between the places that tell the direction. */
const COURSE_STEP = 1
/** Seconds from one direction to the next. */
const COURSE_INTERVAL = 0.2
/** Meters. Shorter moves can be errors of the GPS. */
const MIN_MOVE = 2

/** Where the aircraft moves to, in radians from north. While it stands, the last direction stays. */
export function courseOf({ points, pointAt }: FlightPath) {
  const courses: Series = { times: [], values: [] }
  const end = points[points.length - 1].time

  for (let { time } = points[0]; time <= end; time += COURSE_INTERVAL) {
    const before = pointAt(time - COURSE_STEP)
    const after = pointAt(time + COURSE_STEP)
    const north = after.north - before.north
    const east = after.east - before.east
    const isMoving = Math.hypot(north, east) >= MIN_MOVE
    const course = isMoving ? Math.atan2(east, north) : courses.values.at(-1)

    if (course !== undefined) {
      courses.times.push(time)
      courses.values.push(course)
    }
  }

  return (time: number) => smoothAngleAt(courses, time, 2 * Math.PI)
}
