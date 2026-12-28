import { carry } from '../log/carry'
import { findFlights } from '../log/flights'
import { indexAt, seriesOf, type Series } from '../log/series'

import type { Blackbox, Session } from './blackbox'

/** The box of arming is the first one in all firmwares. */
const ARM = 1

const NOTHING: Series = { times: [], values: [] }

export const startOf = ({ sessions }: Blackbox) => sessions[0].start
export const endOf = ({ sessions }: Blackbox) => sessions[sessions.length - 1].end

/** Finds the flight at a time. Between two flights it is the first of them. */
export function sessionFinder({ sessions }: Pick<Blackbox, 'sessions'>) {
  const starts = sessions.map(({ start }) => start)

  return (time: number) => Math.max(0, indexAt(starts, time))
}

/** Seconds since the flight controller was switched on. */
export function clockReader(log: Blackbox) {
  const find = sessionFinder(log)

  return (time: number) => {
    const { start, clock } = log.sessions[find(time)]

    return time - start + clock
  }
}

/** Carries a state through every flight. It begins anew with each of them. */
export function carryFlights<State>(
  log: Blackbox,
  initial: State,
  next: (state: State, time: number) => State,
) {
  const find = sessionFinder(log)

  const stateAt = carry(
    startOf(log),
    endOf(log),
    { session: 0, state: initial },
    (carried, time) => {
      const session = find(time)

      return { session, state: next(session === carried.session ? carried.state : initial, time) }
    },
  )

  return (time: number) => stateAt(time).state
}

/** For every flight, adds up the flights before it since the flight controller was switched on. */
export const sumEarlier = ({ sessions }: Blackbox, valueOf: (session: Session) => number) =>
  sessions.reduce<number[]>((sums, { isRestarted }, i) => {
    const isFirst = i === 0 || isRestarted

    return [...sums, isFirst ? 0 : sums[i - 1] + valueOf(sessions[i - 1])]
  }, [])

/** Finds when the aircraft was armed. A log without this switch is only written while it is. */
export function readFlights(log: Blackbox) {
  const boxes = seriesOf(log.slow, 'flightModeFlags')
  const hasSwitch = boxes.values.some((flags) => (flags & ARM) !== 0)
  const switches = hasSwitch ? boxes : { times: [], values: [] }

  const changes = log.sessions.flatMap(({ start, end }) => [
    ...(hasSwitch ? [] : [{ time: start, value: 1 }]),
    ...switches.times.flatMap((time, i) =>
      time >= start && time < end ? [{ time, value: switches.values[i] & ARM }] : [],
    ),
    { time: end, value: 0 },
  ])

  const armed: Series = {
    times: changes.map(({ time }) => time),
    values: changes.map(({ value }) => value),
  }

  return findFlights(armed, NOTHING, startOf(log), endOf(log))
}
