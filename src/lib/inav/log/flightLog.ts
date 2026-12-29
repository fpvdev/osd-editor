import type { Blackbox } from '../../blackbox/blackbox'
import { readGyro } from '../../blackbox/readers/gyro'
import { endOf, readFlights, startOf } from '../../blackbox/sessions'
import { steadyAttitude } from '../../log/attitude'
import type { FlightLog } from '../../log/flightLog'
import { modeSpans } from '../../log/modes'
import { seriesOf, valueAt } from '../../log/series'

import { BOX2, hasBit, STATE } from './flags'
import { readMissions } from './mission'
import { isInMission } from './navigation'
import { readFlight } from './readings'
import { createLogScene } from './scene'
import { MODE_KINDS, modeName } from './states'
import { readSticks } from './sticks'
import { findMissing } from './unknown'

/** The columns that the OSD needs. The others would take much memory. */
export const NEEDED =
  /^(GPS_|nav(State|Pos|Vel|TgtPos)|acc|gyroADC|attitude|vbat|amperage|rssi|AirSpeed|surfaceRaw|rcData|rcCommand\[3|active|flightMode|state|failsafe|rxSignal|hwHealth|power|sag|wind|IMU|baroT|sens|esc)/

const LAYOUT_SWITCHES = [
  { bit: BOX2.layout3, layout: 3 },
  { bit: BOX2.layout2, layout: 2 },
  { bit: BOX2.layout1, layout: 1 },
]

/** A plane that can hover is a plane, even when it began as a multirotor. */
function aircraftOf({ slow }: Blackbox): FlightLog['aircraft'] {
  const states = seriesOf(slow, 'stateFlags').values
  const has = (bit: number) => states.some((flags) => hasBit(flags, bit))

  if (has(STATE.isAirplane)) {
    return 'plane'
  }

  return has(STATE.isMultirotor) ? 'quad' : null
}

/** Opens a blackbox log of INAV. */
export function openLog(log: Blackbox): FlightLog {
  const flight = readFlight(log)
  const start = startOf(log)
  const end = endOf(log)
  const { flights, armedFrom } = readFlights(log)
  const missing = findMissing(log, flight)
  const attitude = steadyAttitude(flight.attitude, start, end)
  const boxes = seriesOf(log.slow, 'flightModeFlags2')

  // The modes are in the slow records, and the states of the navigation that they need are not.
  const moments = [...log.slow.times, ...changesOf(seriesOf(log.main, 'navState'))].toSorted(
    (a, b) => a - b,
  )

  const waypoints = moments
    .map((time) => ({ time, states: flight.statesAt(time) }))
    .map(({ time, states }) => ({
      time,
      number: isInMission(states.navigation) ? states.waypoint : 0,
    }))
    .filter(({ number }, i, all) => number > 0 && number !== all[i - 1]?.number)

  const changes = moments.map((time) => ({ time, name: modeName(flight.statesAt(time)).trim() }))

  return {
    firmware: 'inav',
    aircraft: aircraftOf(log),
    layout: null,
    start,
    end,
    clockRate: 1,
    flights,
    modes: modeSpans(changes, MODE_KINDS, start, end),
    waypoints,
    missions: readMissions(log, waypoints, flight.gps.positions),
    armedFrom,
    rollAt: flight.attitude.rollAt,
    horizon: missing.has('ARTIFICIAL_HORIZON')
      ? null
      : { rollAt: attitude.rollAt, pitchAt: (time) => -attitude.pitchAt(time) },
    headingAt: missing.has('HEADING') ? null : flight.attitude.yawAt,
    gyro: readGyro(log),
    sticksAt: readSticks(log),
    groundSpeedAt: flight.groundSpeedAt,
    airspeedAt: missing.has('AIR_SPEED') ? null : flight.airspeedAt,
    positions: flight.gps.positions,
    missing,
    createScene: (options) =>
      createLogScene({ ...options, readingsAt: flight.readingsAt, missing, start, attitude }),
    followScreens: () => (time) => {
      const flags = valueAt(boxes, time, 0)

      return LAYOUT_SWITCHES.find(({ bit }) => hasBit(flags, bit))?.layout ?? 0
    },
  }
}

/** The times when a value changes. */
const changesOf = ({ times, values }: ReturnType<typeof seriesOf>) =>
  times.filter((_, i) => values[i] !== values[i - 1])
