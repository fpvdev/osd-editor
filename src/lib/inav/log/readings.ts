import type { Blackbox } from '../../blackbox/blackbox'
import { readDates } from '../../blackbox/readers/clock'
import { readGps } from '../../blackbox/readers/gps'
import { readPower } from '../../blackbox/readers/power'
import { carryFlights, clockReader, sessionFinder, sumEarlier } from '../../blackbox/sessions'
import { follow, STEP } from '../../log/carry'
import { seriesOf, smoothAngleAt, smoothAt, valueAt } from '../../log/series'
import { efficiencyAt } from '../flight'
import type { Readings } from '../readings'
import type { Settings } from '../settings'

import { readBattery } from './battery'
import { hasBit, STATE } from './flags'
import { findManualLaunches } from './launch'
import { messageAt } from './messages'
import { hasAutomaticThrottle, isLaunching, isWaypointHeld } from './navigation'
import { modeName, readStates } from './states'
import { UNKNOWN } from './unknown'

const HIGHEST_RSSI = 1023
/** The first version that shows an RSSI of 100 percent. */
const FULL_RSSI_VERSION = 8
/** The GPS tells the heading of an airplane from this speed, in centimeters per second. */
const HEADING_SPEED = 500
/** The throttle in percent that begins a launch. */
const LAUNCH_THROTTLE = 15
/** Seconds that a value takes to follow a change. */
const LOAD_DELAY = 0.2
const EFFICIENCY_DELAY = 1 / (2 * Math.PI)
const SINK_DELAY = 1 / Math.PI

/** What INAV counts from the arming on. */
interface Counted {
  /** Seconds. An airplane is in the air after its launch. */
  airTime: number
  isLaunched: boolean
  hasGpsHeading: boolean
  /** Centimeters and centimeters per second. */
  travelled: number
  maxGroundSpeed: number
  max3dSpeed: number
  maxAirspeed: number
  /** Smoothed values. */
  load: number
  climb: number
  efficiency: Readings['efficiency']
}

const NOTHING_COUNTED: Counted = {
  airTime: 0,
  isLaunched: false,
  hasGpsHeading: false,
  travelled: 0,
  maxGroundSpeed: 0,
  max3dSpeed: 0,
  maxAirspeed: 0,
  load: 100,
  climb: 0,
  efficiency: { charge: 0, energy: 0 },
}

const isHealthy = (health: number, sensor: number) => ((health >>> (2 * sensor)) & 3) === 1
const COMPASS = 2
const PITOT = 6

/** Finds what the sensors told. */
function readSensors(log: Blackbox) {
  const { main, slow } = log
  const column = (name: string) => seriesOf(main, name)
  const state = (name: string) => seriesOf(slow, name)

  return {
    roll: column('attitude[0]'),
    pitch: column('attitude[1]'),
    yaw: column('attitude[2]'),
    position: [0, 1, 2].map((axis) => column(`navPos[${axis}]`)),
    velocity: [0, 1, 2].map((axis) => column(`navVel[${axis}]`)),
    target: [0, 1].map((axis) => column(`navTgtPos[${axis}]`)),
    acceleration: [0, 1, 2].map((axis) => column(`accSmooth[${axis}]`)),
    navigation: column('navState'),
    airspeed: column('AirSpeed'),
    surface: column('surfaceRaw'),
    rssi: column('rssi'),
    throttle: column('rcCommand[3]'),
    throttleStick: column('rcData[3]'),
    health: state('hwHealthStatus'),
    milliohms: state('powerSupplyImpedance'),
    restingVoltage: state('sagCompensatedVBat'),
    wind: [0, 1, 2].map((axis) => state(`wind[${axis}]`)),
    imuTemperature: state('IMUTemperature'),
    barometerTemperature: state('baroTemperature'),
    temperatures: Array.from({ length: 8 }, (_, i) => state(`sens${i}Temp`)),
    escRpm: state('escRPM'),
    escTemperature: state('escTemperature'),
  }
}

/** Decidegrees. */
const TURN = 3600
const RADIANS = (2 * Math.PI) / TURN

/** Reads the flight. The units are those of the OSD of INAV. */
export function readFlight(log: Blackbox) {
  const sensors = readSensors(log)
  const statesAt = readStates(log)
  const gps = readGps(log)
  const power = readPower(log, { voltage: 'vbat', current: 'amperage' })
  const batteryAt = readBattery(log, power)
  const clockAt = clockReader(log)
  const dateAt = readDates(log)
  const findSession = sessionFinder(log)
  const manualLaunches = findManualLaunches(log)
  const isLaunchManual = (time: number) => manualLaunches[findSession(time)]
  const settingsAt = (time: number) => log.sessions[findSession(time)].settings

  const attitude = {
    rollAt: (time: number) => smoothAngleAt(sensors.roll, time, TURN) * RADIANS,
    pitchAt: (time: number) => smoothAngleAt(sensors.pitch, time, TURN) * RADIANS,
    yawAt: (time: number) => smoothAngleAt(sensors.yaw, time, TURN) * RADIANS,
  }

  const climbAt = (time: number) => smoothAt(sensors.velocity[2], time, 0)

  const loadsAt = (time: number) => {
    const unit = Number(settingsAt(time).get('acc_1G')) || 1

    return sensors.acceleration.map((axis) => (valueAt(axis, time, 0) / unit) * 100)
  }

  const throttleAt = (time: number, isScaled: boolean) => {
    if (!isScaled) {
      return Math.trunc((valueAt(sensors.throttleStick, time, 1000) - 1000) / 10)
    }

    const [idle = 1000, full = 2000] = ['minthrottle', 'maxthrottle'].map((name) =>
      Number(settingsAt(time).get(name)),
    )

    return Math.trunc(((valueAt(sensors.throttle, time, idle) - idle) * 100) / (full - idle))
  }

  const rssiAt = (time: number) => {
    const version = Number(settingsAt(time).get('Firmware revision')?.match(/\d+/)?.[0])
    const rssi = Math.trunc((valueAt(sensors.rssi, time, 0) * 100) / HIGHEST_RSSI)

    return Math.min(version >= FULL_RSSI_VERSION ? 100 : 99, rssi)
  }

  const countedAt = carryFlights(log, NOTHING_COUNTED, (counted, time) => {
    const { isAirplane, navigation } = statesAt(time)
    const velocity = sensors.velocity.map((axis) => valueAt(axis, time, 0))
    const speed = gps.speedAt(time)
    const airspeed = valueAt(sensors.airspeed, time, 0)
    const { charge, energy } = efficiencyAt(power.currentAt(time), power.voltageAt(time), speed)

    const isLaunched =
      counted.isLaunched ||
      isLaunchManual(time) ||
      !isLaunching(navigation) ||
      throttleAt(time, true) >= LAUNCH_THROTTLE

    return {
      isLaunched,
      airTime: counted.airTime + (isAirplane && !isLaunched ? 0 : STEP),
      hasGpsHeading: counted.hasGpsHeading || (isAirplane && speed >= HEADING_SPEED),
      travelled: counted.travelled + Math.hypot(velocity[0], velocity[1]) * STEP,
      maxGroundSpeed: Math.max(counted.maxGroundSpeed, speed),
      max3dSpeed: Math.max(counted.max3dSpeed, Math.hypot(speed, velocity[2])),
      maxAirspeed: Math.max(counted.maxAirspeed, airspeed),
      load: follow(counted.load, Math.hypot(...loadsAt(time)), LOAD_DELAY),
      climb: follow(counted.climb, velocity[2], SINK_DELAY),
      efficiency:
        speed > 0
          ? {
              charge: follow(counted.efficiency.charge, charge, EFFICIENCY_DELAY),
              energy: follow(counted.efficiency.energy, energy, EFFICIENCY_DELAY),
            }
          : counted.efficiency,
    }
  })

  const earlierAirTimes = sumEarlier(log, ({ end }) => countedAt(end).airTime)

  /** Kept in the log only until the aircraft goes on. */
  const holdSecondsAt = (time: number) => {
    const { times, values } = sensors.navigation
    const next = values.findIndex((state, i) => times[i] > time && !isWaypointHeld(state))

    return Math.max(0, Math.trunc((times[next] ?? time) - time))
  }

  const messageOf = (time: number, settings: Settings) => {
    const states = statesAt(time)
    const [north, east] = sensors.target.map(
      (axis, i) => valueAt(axis, time, 0) - valueAt(sensors.position[i], time, 0),
    )

    const facts = {
      states,
      waypointDistance: Math.hypot(north, east),
      waypointCount: Number(settingsAt(time).get('waypoints')?.split(',')[0] ?? 0),
      holdSeconds: isWaypointHeld(states.navigation) ? holdSecondsAt(time) : 0,
      isLaunched: countedAt(time).isLaunched,
      isLaunchManual: isLaunchManual(time),
    }

    return messageAt(clockAt(time) * 1000, facts, settings)
  }

  const headingAt = (time: number) => {
    const { states } = statesAt(time)
    const health = valueAt(sensors.health, time, 0)
    const hasCompass = isHealthy(health, COMPASS) && hasBit(states, STATE.isCompassCalibrated)

    return hasCompass || countedAt(time).hasGpsHeading
  }

  const windAt = (time: number) => {
    const [north, east, vertical] = sensors.wind.map((axis) => valueAt(axis, time, 0))
    const degrees = (Math.atan2(east, north) * 180) / Math.PI

    return {
      hasWind: north !== 0 || east !== 0,
      wind: { speed: Math.hypot(north, east), direction: (degrees + 360) % 360, vertical },
    }
  }

  const readingsAt = (time: number, settings: Settings): Readings => {
    const states = statesAt(time)
    const counted = countedAt(time)
    const homeward = gps.homewardAt(time)
    const place = gps.placeAt(time)
    const { charge, energy } = power.usedAt(time)
    const { cells, ...battery } = batteryAt(time)
    const voltage = power.voltageAt(time)
    const restingVoltage = valueAt(sensors.restingVoltage, time, voltage)
    const altitude = smoothAt(sensors.position[2], time, 0)
    const climb = climbAt(time)
    const { start } = log.sessions[findSession(time)]
    const isThrottleAutomatic = hasAutomaticThrottle(states.navigation)
    const isSinking = counted.climb <= -1
    const hasCapacity = settings.batteryCapacity > 0 && battery.isBatteryFullAtStart
    const remaining = Math.max(0, settings.batteryCapacity - charge)

    return {
      ...UNKNOWN,
      ...battery,
      percent: hasCapacity
        ? Math.trunc((remaining * 100) / settings.batteryCapacity)
        : battery.percent,
      ...windAt(time),
      time: Math.round(clockAt(time) * 1000),
      roll: Math.round(attitude.rollAt(time) / RADIANS),
      pitch: Math.round(attitude.pitchAt(time) / RADIANS),
      yaw: (Math.round(attitude.yawAt(time) / RADIANS) + TURN) % TURN,
      course: gps.courseAt(time) * 10,
      hasHeading: headingAt(time),
      isAirplane: states.isAirplane,
      altitude: Math.round(altitude),
      altitudeAboveSea: Math.round(altitude + (gps.altitudeAt(start) * 100 || 0)),
      verticalSpeed: Math.round(climb),
      groundSpeed: gps.speedAt(time),
      maxGroundSpeed: counted.maxGroundSpeed,
      hasAirspeed: isHealthy(valueAt(sensors.health, time, 0), PITOT),
      airspeed: valueAt(sensors.airspeed, time, 0),
      maxAirspeed: counted.maxAirspeed,
      max3dSpeed: Math.round(counted.max3dSpeed),
      rangefinder: valueAt(sensors.surface, time, -1),
      gForce: Math.round(counted.load),
      gForceAxes: loadsAt(time).map(Math.round) as Readings['gForceAxes'],
      hasFix: hasBit(states.states, STATE.hasFix) || hasBit(states.states, STATE.hasEstimatedFix),
      hasHome: hasBit(states.states, STATE.hasHome),
      satellites: gps.satellitesAt(time),
      hdop: valueAt(seriesOf(log.gps, 'GPS_hdop'), time, 0),
      latitude: Math.round(place.latitude),
      longitude: Math.round(place.longitude),
      homeDistance: Math.trunc(homeward.distance),
      homeDirection: Math.trunc(homeward.direction / 100),
      takeoffHeading: Math.trunc(valueAt(sensors.yaw, start, 0) / 10),
      travelled: Math.round(counted.travelled),
      voltage,
      restingVoltage,
      cellVoltage: Math.trunc(voltage / cells),
      restingCellVoltage: Math.trunc(restingVoltage / cells),
      current: power.currentAt(time),
      consumed: Math.trunc(charge),
      remaining: Math.trunc(remaining),
      consumedEnergy: Math.trunc(energy),
      efficiency: counted.efficiency,
      milliohms: valueAt(sensors.milliohms, time, 0),
      rssi: rssiAt(time),
      throttle: throttleAt(time, true),
      shownThrottle: throttleAt(time, isThrottleAutomatic),
      isThrottleAutomatic,
      escRpm: valueAt(sensors.escRpm, time, 0),
      escTemperature: valueAt(sensors.escTemperature, time, 0) * 10,
      imuTemperature: valueAt(sensors.imuTemperature, time, 0),
      barometerTemperature: valueAt(sensors.barometerTemperature, time, 0),
      temperatures: sensors.temperatures.map((sensor) => valueAt(sensor, time, 0)),
      isArmed: true,
      mode: modeName(states),
      message: messageOf(time, settings),
      onTime: Math.trunc(clockAt(time)),
      flightTime: Math.trunc(earlierAirTimes[findSession(time)] + counted.airTime),
      glideTime: isSinking ? Math.round(altitude / Math.abs(Math.trunc(counted.climb))) : 0,
      glideslope: counted.climb < 0 ? gps.speedAt(time) / -counted.climb : null,
      date: dateAt(time) ?? UNKNOWN.date,
      craftName: settingsAt(time).get('Craft name') ?? '',
    }
  }

  return {
    attitude,
    power,
    gps,
    statesAt,
    readingsAt,
    groundSpeedAt: gps.hasGps ? (time: number) => gps.speedAt(time) / 100 : null,
    airspeedAt: (time: number) => valueAt(sensors.airspeed, time, 0) / 100,
    hasDate: dateAt(log.sessions[0].start) !== null,
  }
}
