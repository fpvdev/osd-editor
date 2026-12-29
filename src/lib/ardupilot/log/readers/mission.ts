import type { Mission } from '../../../log/flightLog'
import type { LogSource } from '../logSource'

import { LAST_NAVIGATION_COMMAND } from './navigation'

const HOME = 0

/** NAV_TAKEOFF and NAV_VTOL_TAKEOFF. The aircraft takes off where it stands. */
const TAKEOFFS = new Set([22, 84])

/** The whole mission is logged at the start and after each upload. Its first command is the home. */
export function readMissions({ table }: LogSource): Mission[] {
  const { times, numbers } = table('CMD')
  const { CNum: positions = [], CId: commands = [], Lat = [], Lng = [] } = numbers
  const missions: Mission[] = []

  times.forEach((time, i) => {
    const number = positions[i]
    const place = { latitude: Lat[i], longitude: Lng[i] }

    if (number === HOME) {
      missions.push({ time, waypoints: [] })

      return
    }

    const waypoints = missions.at(-1)?.waypoints
    const isFlownTo = commands[i] <= LAST_NAVIGATION_COMMAND && !TAKEOFFS.has(commands[i])
    const hasPlace = place.latitude !== 0 || place.longitude !== 0

    // Old versions also log a command when it begins.
    if (isFlownTo && hasPlace && waypoints?.every((waypoint) => waypoint.number !== number)) {
      waypoints.push({ number, ...place })
    }
  })

  return missions
}
