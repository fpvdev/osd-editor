import type { Blackbox } from '../../blackbox/blackbox'
import { readDates } from '../../blackbox/readers/clock'
import { readGps } from '../../blackbox/readers/gps'
import { readPower } from '../../blackbox/readers/power'
import { carryFlights, clockReader, sessionFinder, sumEarlier } from '../../blackbox/sessions'
import type { Attitude } from '../../log/attitude'
import { follow, STEP } from '../../log/carry'
import { seriesOf, smoothAt, valueAt } from '../../log/series'
import type { Sticks } from '../../osd/sticks'
import type { Readings } from '../readings'

import { readAttitude } from './attitude'
import { readBattery } from './battery'
import { modeName, readStates } from './states'
import { UNKNOWN } from './unknown'

const HIGHEST_RSSI = 1023
/** Betaflight does not count smaller speeds, in centimeters per second. */
const LEAST_COUNTED_SPEED = 15
/** stateFlags_t */
const HOME = 1 << 0
const FIX = 1 << 1

/** Seconds that a value takes to follow a change. */
const CURRENT_DELAY = 1 / (2 * Math.PI)
const CLIMB_DELAY = 0.5

const DECIDEGREES = 1800 / Math.PI

const LEVEL: Attitude = { rollAt: () => 0, pitchAt: () => 0, yawAt: () => 0 }

/** What Betaflight counts from the arming on. */
interface Counted {
  /** Centimeters. */
  flown: number
  /** Smoothed values. */
  current: number | null
  climb: number
}

const NOTHING_COUNTED: Counted = { flown: 0, current: null, climb: 0 }

/** Finds how high the aircraft is, in centimeters over the place where it was armed. */
function readAltitude({ main, gps, sessions }: Blackbox, findSession: (time: number) => number) {
  // The name was different before Betaflight 4.4.
  const barometer = seriesOf(main, 'BaroAlt' in main.numbers ? 'BaroAlt' : 'baroAlt')
  const satellites = seriesOf(gps, 'GPS_altitude')
  const hasBarometer = barometer.times.length > 0
  const [source, scale] = hasBarometer ? [barometer, 1] : [satellites, 10]
  const readAt = (time: number) => smoothAt(source, time, 0) * scale

  return {
    hasAltitude: source.times.length > 0,
    altitudeAt: (time: number) => readAt(time) - readAt(sessions[findSession(time)].start),
  }
}

/** Finds what the pilot did. */
function readSticks({ main, sessions }: Blackbox, findSession: (time: number) => number) {
  const commands = [0, 1, 2, 3].map((axis) => seriesOf(main, `rcCommand[${axis}]`))

  return (time: number): Sticks => {
    const { settings } = sessions[findSession(time)]
    const scale = settings.get('blackbox_high_resolution') === '1' ? 10 : 1
    const values = commands.map((axis, i) => valueAt(axis, time, i === 3 ? 1000 : 0) / scale)
    const [roll, pitch, yaw, throttle] = values

    return {
      roll: roll / 500,
      pitch: pitch / 500,
      yaw: -yaw / 500,
      throttle: (throttle - 1500) / 500,
    }
  }
}

/** Reads the motors: how hard they work, from 0 to 1, and how fast they turn a minute. */
function readMotors({ main, sessions }: Blackbox, findSession: (time: number) => number) {
  const columns = (name: string) =>
    Array.from({ length: 8 }, (_, i) => seriesOf(main, `${name}[${i}]`)).filter(
      ({ times }) => times.length > 0,
    )

  const outputs = columns('motor')
  const speeds = columns('eRPM')

  return (time: number) => {
    const { settings } = sessions[findSession(time)]
    const [low = 1000, high = 2000] = settings.get('motorOutput')?.split(',').map(Number) ?? []
    const magnetPairs = (Number(settings.get('motor_poles')) || 14) / 2

    return {
      motors: outputs.map((motor) => (valueAt(motor, time, low) - low) / (high - low)),
      motorSpeeds: speeds.map((speed) => Math.round((valueAt(speed, time, 0) * 100) / magnetPairs)),
    }
  }
}

/** Reads the flight. The units are those of the OSD of Betaflight. */
export function readFlight(log: Blackbox) {
  const { main, slow, sessions } = log
  const findSession = sessionFinder(log)
  const statesAt = readStates(log)
  const gps = readGps(log)
  const power = readPower(log, { voltage: 'vbatLatest', current: 'amperageLatest' })
  const batteryAt = readBattery(log, power)
  const clockAt = clockReader(log)
  const dateAt = readDates(log)
  const sticksAt = readSticks(log, findSession)
  const motorsAt = readMotors(log, findSession)
  const { hasAltitude, altitudeAt } = readAltitude(log, findSession)
  const known = readAttitude(log, gps)
  const attitude = known?.attitude ?? LEVEL
  const flags = seriesOf(slow, 'stateFlags')
  const rssi = seriesOf(main, 'rssi')
  const airspeed = seriesOf(main, 'pitot[0]')
  const rangefinder = seriesOf(main, 'surfaceRaw')
  const acceleration = [0, 1, 2].map((axis) => seriesOf(main, `accSmooth[${axis}]`))

  const countedAt = carryFlights(log, NOTHING_COUNTED, ({ flown, current, climb }, time) => {
    const speed = gps.speedAt(time)
    const measured = power.currentAt(time)
    const { start } = sessions[findSession(time)]
    const before = Math.max(start, time - STEP)

    return {
      flown: flown + (speed > LEAST_COUNTED_SPEED ? speed * STEP : 0),
      current: follow(current ?? measured, measured, CURRENT_DELAY),
      climb: follow(climb, (altitudeAt(time) - altitudeAt(before)) / STEP, CLIMB_DELAY),
    }
  })

  const earlierTimes = sumEarlier(log, ({ start, end }) => end - start)

  const loadAt = (time: number) => {
    const unit = Number(sessions[findSession(time)].settings.get('acc_1G')) || 1

    return Math.hypot(...acceleration.map((axis) => valueAt(axis, time, 0) / unit))
  }

  const headingAt = (time: number) => {
    const yaw = Math.round(attitude.yawAt(time) * DECIDEGREES)

    return ((yaw % 3600) + 3600) % 3600
  }

  const warningOf = (time: number, battery: Readings['battery']): Readings['warning'] => {
    const { isFailsafe, isOn } = statesAt(time)

    if (isFailsafe) {
      return { text: 'FAIL SAFE', severity: 'critical' }
    }

    if (isOn('crashFlip')) {
      return { text: '> CRASH FLIP <', severity: 'info' }
    }

    if (battery === 'critical') {
      return { text: ' LAND NOW', severity: 'critical' }
    }

    if (isOn('headFree')) {
      return { text: 'HEADFREE', severity: 'warning' }
    }

    return battery === 'warning' ? { text: 'LOW BATTERY', severity: 'warning' } : null
  }

  const readingsAt = (time: number): Readings => {
    const states = statesAt(time)
    const counted = countedAt(time)
    const battery = batteryAt(time)
    const homeward = gps.homewardAt(time)
    const place = gps.placeAt(time)
    const sticks = sticksAt(time)
    const { charge, energy } = power.usedAt(time)
    const state = valueAt(flags, time, 0)
    const { start, settings } = sessions[findSession(time)]
    const armedTime = Math.max(0, time - start)
    const flightTime = earlierTimes[findSession(time)] + armedTime

    return {
      ...UNKNOWN,
      ...battery,
      ...motorsAt(time),
      roll: Math.round(attitude.rollAt(time) * DECIDEGREES),
      pitch: Math.round(attitude.pitchAt(time) * DECIDEGREES),
      yaw: headingAt(time),
      gForce: loadAt(time),
      altitude: Math.round(altitudeAt(time)),
      altitudeAboveSea: gps.altitudeAt(time) * 10,
      verticalSpeed: Math.round(counted.climb),
      hasAltitude,
      groundSpeed: gps.speedAt(time),
      hasAirspeed: airspeed.times.length > 0,
      airspeed: valueAt(airspeed, time, 0),
      hasFix: (state & FIX) !== 0,
      hadFix: (state & FIX) !== 0,
      hasHome: (state & HOME) !== 0 && homeward.hasHome,
      satellites: gps.satellitesAt(time),
      latitude: Math.round(place.latitude),
      longitude: Math.round(place.longitude),
      homeDistance: Math.trunc(homeward.distance),
      homeDirection: Math.trunc(homeward.direction / 10),
      flownDistance: Math.round(counted.flown),
      current: Math.round(counted.current ?? 0),
      consumed: Math.trunc(charge),
      wattHours: energy / 1000,
      rssi: Math.trunc((valueAt(rssi, time, 0) * 100) / HIGHEST_RSSI),
      throttle: Math.trunc(Math.min(100, Math.max(0, (sticks.throttle + 1) * 50))),
      sticks,
      isArmed: true,
      isUpsideDownOnGround: states.isOn('crashFlip'),
      mode: modeName(states),
      warning: warningOf(time, battery.battery),
      onTime: clockAt(time),
      flightTime,
      armedTime,
      launchTime: armedTime,
      date: dateAt(time) ?? UNKNOWN.date,
      craftName: settings.get('Craft name') ?? '',
      lidarDistance: valueAt(rangefinder, time, 0),
    }
  }

  return {
    attitude,
    hasAttitude: known !== null,
    hasHeading: known?.hasHeading ?? false,
    groundSpeedAt: gps.hasGps ? (time: number) => gps.speedAt(time) / 100 : null,
    airspeedAt: (time: number) => valueAt(airspeed, time, 0) / 100,
    hasAltitude,
    hasDate: dateAt(sessions[0].start) !== null,
    power,
    gps,
    statesAt,
    sticksAt: main.numbers['rcCommand[0]'] ? sticksAt : null,
    readingsAt,
  }
}
