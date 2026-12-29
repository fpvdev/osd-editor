import { toSource } from '../../device/reading'
import { steadyAttitude, type Attitude } from '../../log/attitude'
import type { FlightLog } from '../../log/flightLog'
import { createSteady } from '../../log/steady'
import type { Params } from '../params'
import type { Sensors } from '../sensors'

import { clockRate } from './clock'
import { readSource } from './logSource'
import { hasAirspeed, readAir } from './readers/air'
import { readFlights } from './readers/flights'
import { readGps } from './readers/gps'
import { readMissions } from './readers/mission'
import { readAttitude, readPlaces, readPosition, readVelocity } from './readers/motion'
import { readNavigation } from './readers/navigation'
import { readBatteries, readFlap, readMotors } from './readers/power'
import { readChannels, readMessages, readRadio } from './readers/radio'
import { readSticks } from './readers/sticks'
import { readSurroundings } from './readers/surroundings'
import { createLogScene } from './scene'
import { followScreens } from './screens'
import { countStatistics } from './statistics'

/** Meters per second. */
const AIRSPEED_SLACK = 0.2
/** Meters. */
const ALTITUDE_SLACK = 0.1

/** What the OSD of ArduPilot needs from a log. */
export interface ArdupilotLog extends Pick<
  FlightLog,
  | 'aircraft'
  | 'start'
  | 'end'
  | 'clockRate'
  | 'flights'
  | 'modes'
  | 'waypoints'
  | 'missions'
  | 'armedFrom'
  | 'rollAt'
  | 'horizon'
  | 'headingAt'
  | 'groundSpeedAt'
  | 'airspeedAt'
  | 'sticksAt'
  | 'positions'
> {
  params: Params
  isArmedAt: (time: number) => boolean
  /** ArduPilot counts the cells of the battery by the highest voltage. */
  highestVoltage: number
  /** What a channel of the radio receives. */
  channelAt: (channel: number, time: number) => number
  sensorsAt: (time: number) => Sensors
  /** The attitude without small turns. The angles go on over the full turn. */
  steadyAttitude: Attitude
  /** Without small changes, for the ladders. The airspeed is 0 while it is not known. */
  steadyAirspeedAt: (time: number) => number
  steadyAltitudeAt: (time: number) => number
}

export function readLog(buffer: ArrayBuffer): ArdupilotLog {
  const log = readSource(buffer)
  const { params, start, end } = log
  const { flights, armedFrom, isArmedAt, flightTimeAt } = readFlights(log)
  const { rollAt, pitchAt, yawAt } = readAttitude(log)
  const { batteriesAt, highestVoltage } = readBatteries(log)
  const { navigationAt, modes, waypoints } = readNavigation(log)
  const positionAt = readPosition(log)
  const velocityAt = readVelocity(log)
  const airAt = readAir(log)
  const motorsAt = readMotors(log)
  const flapAt = readFlap(log)
  const gpsAt = readGps(log)
  const surroundingsAt = readSurroundings(log)
  const radioAt = readRadio(log)
  const messageAt = readMessages(log)

  const groundSpeedAt = (time: number) => {
    const { velocityNorth, velocityEast } = velocityAt(time)

    return Math.hypot(velocityNorth, velocityEast)
  }

  const statisticsAt = countStatistics(start, end, (time) => {
    const { homeDistance, altitude } = positionAt(time)

    return {
      isArmed: isArmedAt(time),
      speed: groundSpeedAt(time),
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
    const { hasAirspeed: isKnown, airspeed } = airAt(time)

    return isKnown ? airspeed : 0
  }

  const steady = (valueAt: (time: number) => number, slack: number) =>
    createSteady({ valueAt, start, end, slack })

  const attitude = steadyAttitude({ rollAt, pitchAt, yawAt }, start, end)

  return {
    aircraft: log.aircraft,
    params,
    start,
    end,
    clockRate: clockRate(log.gps),
    flights,
    modes,
    waypoints,
    missions: readMissions(log),
    armedFrom,
    isArmedAt,
    highestVoltage,
    channelAt: readChannels(log),
    sticksAt: readSticks(log),
    positions: readPlaces(log),
    sensorsAt,
    rollAt,
    horizon: log.table('ATT').times.length > 0 ? attitude : null,
    headingAt: yawAt,
    groundSpeedAt: velocityAt(start).hasVelocity ? groundSpeedAt : null,
    airspeedAt: hasAirspeed(log) ? knownAirspeedAt : null,
    steadyAttitude: attitude,
    steadyAirspeedAt: steady(knownAirspeedAt, AIRSPEED_SLACK),
    steadyAltitudeAt: steady((time) => positionAt(time).altitude, ALTITUDE_SLACK),
  }
}

/** Opens a log of ArduPilot with the layout that is in its parameters. */
export function openLog(buffer: ArrayBuffer): FlightLog {
  const log = readLog(buffer)

  return {
    ...log,
    firmware: 'ardupilot',
    gyro: null,
    layout: toSource(log.params),
    missing: new Set(),
    createScene: (options) => createLogScene({ ...options, log }),
    followScreens: (values) => followScreens(log, values),
  }
}
