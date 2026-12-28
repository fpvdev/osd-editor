import type { Blackbox } from '../../blackbox/blackbox'
import { sessionFinder } from '../../blackbox/sessions'

import { isLaunching } from './navigation'

/** The raised stick, in microseconds. */
const RAISED = 1300
/** How much the scale of the throttle can change it. */
const SCALING = 100

/** Tells for every flight whether the motor followed the stick during the launch. */
export function findManualLaunches({ main, sessions }: Blackbox) {
  const {
    navState: states = [],
    'rcData[3]': stick = [],
    'rcCommand[3]': throttle = [],
  } = main.numbers

  const findSession = sessionFinder({ sessions })

  const raised = main.times.flatMap((time, i) =>
    isLaunching(states[i]) && stick[i] >= RAISED
      ? [{ session: findSession(time), isFollowed: throttle[i] > stick[i] - SCALING }]
      : [],
  )

  return sessions.map((_, index) => {
    const moments = raised.filter(({ session }) => session === index)

    return moments.length > 0 && moments.every(({ isFollowed }) => isFollowed)
  })
}
