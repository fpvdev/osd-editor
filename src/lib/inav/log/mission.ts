import type { Blackbox } from '../../blackbox/blackbox'
import type { Mission, Waypoint, WaypointStart } from '../../log/flightLog'
import { placeFrom } from '../../log/location'
import type { Positions } from '../../log/positions'
import { indexAt } from '../../log/series'

import { isOnTheWay } from './navigation'

const CENTIMETERS = 100

/** The log only has the waypoints that the aircraft flew to, in centimeters from its origin. */
export function readMissions(
  { main }: Blackbox,
  starts: WaypointStart[],
  positions: Positions | null,
): Mission[] {
  const { times, numbers } = main
  const { navState: states = [] } = numbers
  const [north, east] = [0, 1].map((axis) => numbers[`navPos[${axis}]`])
  const [targetNorth, targetEast] = [0, 1].map((axis) => numbers[`navTgtPos[${axis}]`])

  if (!positions || !north || !east || !targetNorth || !targetEast) {
    return []
  }

  const waypoints = new Map<number, Waypoint>()

  starts.forEach(({ number, time }, leg) => {
    const first = indexAt(times, time) + 1
    const last = leg + 1 < starts.length ? indexAt(times, starts[leg + 1].time) : times.length - 1
    const records = Array.from({ length: last - first + 1 }, (_, i) => first + i)
    const onTheWay = records.filter((record) => isOnTheWay(states[record]))

    // The number of the waypoint and its place can change at slightly different times.
    const middle = onTheWay[onTheWay.length >> 1]

    if (middle !== undefined) {
      const place = placeFrom(positions.placeAt(times[middle]), {
        north: (targetNorth[middle] - north[middle]) / CENTIMETERS,
        east: (targetEast[middle] - east[middle]) / CENTIMETERS,
      })

      waypoints.set(number, { number, ...place })
    }
  })

  return [
    { time: times[0], waypoints: [...waypoints.values()].toSorted((a, b) => a.number - b.number) },
  ]
}
