import type { Blackbox } from '../../blackbox/blackbox'
import { readGyro } from '../../blackbox/readers/gyro'
import { endOf, readFlights, startOf } from '../../blackbox/sessions'
import { steadyAttitude } from '../../log/attitude'
import type { FlightLog } from '../../log/flightLog'
import { modeSpans } from '../../log/modes'
import { setting } from '../file'

import { readFlight } from './readings'
import { createLogScene } from './scene'
import { MODE_KINDS, modeName } from './states'
import { findMissing } from './unknown'

/** The columns that the OSD needs. The others would take much memory. */
export const NEEDED =
  /^(GPS_|rcCommand|vbat|amperage|[Bb]aroAlt|surfaceRaw|rssi|pitot|gyroADC|acc|imu|motor|eRPM|flight|state|failsafe)/

/** Opens a blackbox log of Betaflight. */
export function openLog(log: Blackbox): FlightLog {
  const flight = readFlight(log)
  const start = startOf(log)
  const end = endOf(log)
  const { flights, armedFrom } = readFlights(log)
  const missing = findMissing(log, flight)
  const attitude = steadyAttitude(flight.attitude, start, end)

  const changes = log.slow.times.map((time) => ({
    time,
    name: modeName(flight.statesAt(time)).trim(),
  }))

  return {
    firmware: 'betaflight',
    // The log only tells how many motors there are, and planes have one or two.
    aircraft: 'motor[2]' in log.main.numbers ? 'quad' : null,
    layout: null,
    start,
    end,
    clockRate: 1,
    flights,
    modes: modeSpans(changes, MODE_KINDS, start, end),
    waypoints: [],
    missions: [],
    armedFrom,
    rollAt: flight.attitude.rollAt,
    horizon: flight.hasAttitude
      ? { rollAt: attitude.rollAt, pitchAt: (time) => -attitude.pitchAt(time) }
      : null,
    headingAt: flight.hasHeading ? flight.attitude.yawAt : null,
    gyro: readGyro(log),
    sticksAt: flight.sticksAt,
    groundSpeedAt: flight.groundSpeedAt,
    airspeedAt: missing.has('AIRSPEED') ? null : flight.airspeedAt,
    positions: flight.gps.positions,
    missing,
    createScene: (options) =>
      createLogScene({ ...options, readingsAt: flight.readingsAt, missing, start, attitude }),
    // The log does not tell when the pilot changed the profile.
    followScreens: (values) => () => setting(values, 'osd_profile'),
  }
}
