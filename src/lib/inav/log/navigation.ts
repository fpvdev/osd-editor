/** The states of the navigation, numbered as navigationPersistentId_e does in every version. */

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

const isOneOf = (...states: number[]) => {
  const known = new Set(states)

  return (state: number) => known.has(state)
}

const DONE = 20
const HOLDING = 35

export const isMissionDone = (state: number) => state === DONE
export const isWaypointHeld = (state: number) => state === HOLDING
export const isOnTheWay = isOneOf(17)
export const isLaunching = isOneOf(26, 28)
export const isEmergencyLanding = isOneOf(...range(22, 24))

export const isAltitudeHeld = isOneOf(2, 3, 6, 7, ...range(32, 34))
export const isPositionHeld = isOneOf(6, 7)
export const isCourseHeld = isOneOf(...range(29, 34))
export const isReturning = isOneOf(...range(8, 14), 36, 38, ...range(39, 41))
export const isInMission = isOneOf(...range(15, 21), HOLDING)
export const isAutoLanding = isOneOf(...range(42, 48))

const usesStickThrottle = isOneOf(0, 1, 25, ...range(29, 31), 45, 46, 48)

/** The flight controller moves the throttle on its own. */
export const hasAutomaticThrottle = (state: number) => !usesStickThrottle(state)

const HOVERING = 36

const MESSAGES: [states: number[], message: string][] = [
  [[8], 'STARTING RTH'],
  [[9], 'ADJUSTING RTH ALTITUDE'],
  [[10], 'EN ROUTE TO HOME'],
  [[38], 'RTH BACK TRACKING'],
  [[11], 'PREPARING TO LAND'],
  [[12, 13, 21, ...range(42, 47)], 'LANDING'],
  [[14, 24, 48], 'LANDED'],
  [[15, 16, 18, 19], 'PREPARING FOR NEXT WAYPOINT'],
  [[22, 23], 'EMERGENCY LANDING'],
]

/** navigationStateMessage() of osd.c */
export function stateMessage(state: number, isAirplane: boolean) {
  if (state === HOVERING) {
    return isAirplane ? 'LOITERING AROUND HOME' : 'HOVERING'
  }

  return MESSAGES.find(([states]) => states.includes(state))?.[1] ?? null
}
