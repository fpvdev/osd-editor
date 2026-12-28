import { toSource } from '../../device/reading'
import type { Params } from '../params'
import type { Sensors } from '../sensors'

import { clockRate } from './clock'
import { readSource } from './logSource'
import type { ModeSpan } from './modes'
import { readAir } from './readers/air'
import { readFlights, type Flight } from './readers/flights'
import { readGps } from './readers/gps'
import { readAttitude, readPosition, readVelocity } from './readers/motion'
import { readNavigation } from './readers/navigation'
import { readBatteries, readFlap, readMotors } from './readers/power'
import { readChannels, readMessages, readRadio } from './readers/radio'
import { readSurroundings } from './readers/surroundings'
import { countStatistics } from './statistics'
import { createSteady } from './steady'

/** The horizon is seen over the real one, so it has to be closer to the truth than the compass. */
const HORIZON_SLACK = Math.PI / 180
const COMPASS_SLACK = 3 * HORIZON_SLACK
/** Meters per second. */
const AIRSPEED_SLACK = 0.2
/** Meters. */
const ALTITUDE_SLACK = 0.1

const TURN = 2 * Math.PI

export interface FlightLog {
  /** The parameters, as a file would have them. */
  source: string
  params: Params
  /** Seconds since the flight controller started. */
  start: number
  end: number
  /** How many seconds of the log are in a real one. */
  clockRate: number
  flights: Flight[]
  modes: ModeSpan[]
  /** When the longest time with the motors armed began. Cameras start to record then. */
  armedFrom: number
  isArmedAt: (time: number) => boolean
  /** ArduPilot counts the cells of the battery by the highest voltage. */
  highestVoltage: number
  /** What a channel of the radio receives. */
  channelAt: (channel: number, time: number) => number
  sensorsAt: (time: number) => Sensors
  /** Radians. */
  rollAt: (time: number) => number
  /** The attitude without small turns. The angles go on over the full turn. */
  steadyRollAt: (time: number) => number
  steadyPitchAt: (time: number) => number
  steadyYawAt: (time: number) => number
  /** Without small changes, for the ladders. The airspeed is 0 while it is not known. */
  steadyAirspeedAt: (time: number) => number
  steadyAltitudeAt: (time: number) => number
}

/** Reads a log of ArduPilot. */
export function readLog(buffer: ArrayBuffer): FlightLog {
  const log = readSource(buffer)
  const { params, start, end } = log
  const { flights, armedFrom, isArmedAt, flightTimeAt } = readFlights(log)
  const { rollAt, pitchAt, yawAt } = readAttitude(log)
  const { batteriesAt, highestVoltage } = readBatteries(log)
  const { navigationAt, modes } = readNavigation(log)
  const positionAt = readPosition(log)
  const velocityAt = readVelocity(log)
  const airAt = readAir(log)
  const motorsAt = readMotors(log)
  const flapAt = readFlap(log)
  const gpsAt = readGps(log)
  const surroundingsAt = readSurroundings(log)
  const radioAt = readRadio(log)
  const messageAt = readMessages(log)

  const statisticsAt = countStatistics(start, end, (time) => {
    const { velocityNorth, velocityEast } = velocityAt(time)
    const { homeDistance, altitude } = positionAt(time)

    return {
      isArmed: isArmedAt(time),
      speed: Math.hypot(velocityNorth, velocityEast),
      homeDistance,
      altitude,
      current: batteriesAt(time).current,
    }
  })

  const sensorsAt = (time: number): Sensors => ({
    roll: rollAt(time),
    pitch: pitchAt(time),
    yaw: yawAt(time),
    ...positionAt(time),
    ...velocityAt(time),
    ...airAt(time),
    ...batteriesAt(time),
    ...motorsAt(time),
    ...flapAt(time),
    ...gpsAt(time),
    ...navigationAt(time),
    ...surroundingsAt(time),
    ...radioAt(time),
    ...messageAt(time),
    ...statisticsAt(time),
    isArmed: isArmedAt(time),
    flightTime: flightTimeAt(time),
    callsign: '',
  })

  const knownAirspeedAt = (time: number) => {
    const { hasAirspeed, airspeed } = airAt(time)

    return hasAirspeed ? airspeed : 0
  }

  const steady = (valueAt: (time: number) => number, slack: number, turn?: number) =>
    createSteady({ valueAt, start, end, slack, turn })

  return {
    source: toSource(params),
    params,
    start,
    end,
    clockRate: clockRate(log.gps),
    flights,
    modes,
    armedFrom,
    isArmedAt,
    highestVoltage,
    channelAt: readChannels(log),
    sensorsAt,
    rollAt,
    steadyRollAt: steady(rollAt, HORIZON_SLACK, TURN),
    steadyPitchAt: steady(pitchAt, HORIZON_SLACK, TURN),
    steadyYawAt: steady(yawAt, COMPASS_SLACK, TURN),
    steadyAirspeedAt: steady(knownAirspeedAt, AIRSPEED_SLACK),
    steadyAltitudeAt: steady((time) => positionAt(time).altitude, ALTITUDE_SLACK),
  }
}
