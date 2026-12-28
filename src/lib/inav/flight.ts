import type { SceneId } from '../osd/scenes'
import { simulate } from '../osd/telemetry'

import { distance } from './format'
import type { Readings } from './readings'
import type { Settings } from './settings'

const CELLS = 4
const FULL_CELL = 420
const WARNING_CELL = 350
const EMPTY_CELL = 330
const WAYPOINT_DISTANCE = 240

/** What a battery reads at this voltage, given in hundredths of a volt. */
function batteryAt(voltage: number) {
  const cellVoltage = Math.trunc(voltage / CELLS)
  const alert = cellVoltage <= EMPTY_CELL ? 'critical' : 'warning'
  const battery: Readings['battery'] = cellVoltage <= WARNING_CELL ? alert : 'ok'
  const percent = ((cellVoltage - EMPTY_CELL) * 100) / (FULL_CELL - EMPTY_CELL)

  return {
    voltage,
    cellVoltage,
    restingVoltage: voltage + 40,
    restingCellVoltage: cellVoltage + 10,
    battery,
    percent: Math.min(100, Math.max(0, Math.trunc(percent))),
  }
}

/** Hundredths of an ampere and a volt, centimeters per second. */
export const efficiencyAt = (current: number, voltage: number, groundSpeed: number) => ({
  charge: current / groundSpeed / 0.0036,
  energy: Math.trunc((current * voltage) / 100) / groundSpeed / 0.0036,
})

function flightAt(time: number, settings: Settings): Readings {
  const t = simulate(time)
  const current = Math.round(t.current * 100)
  const voltage = Math.round(t.voltage * 100)
  const altitude = Math.round(t.altitude * 100)
  const groundSpeed = Math.round((t.speed / 3.6) * 100)
  const yaw = Math.round(t.heading * 10) % 3600
  const course = (Math.round(t.heading * 100 + 600 * t.wave(11)) + 36000) % 36000

  return {
    ...batteryAt(voltage),
    time: Math.round(time * 1000),
    roll: Math.round((t.roll * 1800) / Math.PI),
    pitch: Math.round(-t.pitch * 10),
    yaw,
    course,
    hasHeading: true,
    isAirplane: true,
    altitude,
    altitudeAboveSea: altitude + 40800,
    verticalSpeed: Math.round(t.climb * 100),
    groundSpeed,
    maxGroundSpeed: 3100,
    minGroundSpeed: 700,
    hasAirspeed: true,
    airspeed: groundSpeed + 200,
    maxAirspeed: 3300,
    max3dSpeed: 3200,
    rangefinder: Math.round(750 + 300 * t.wave(15)),
    gForce: Math.round(t.load * 100),
    gForceAxes: [12, -34, Math.round(t.load * 100)],
    hasFix: true,
    hasHome: true,
    satellites: 14,
    hdop: 80,
    latitude: Math.round(t.latitude * 1e7),
    longitude: Math.round(t.longitude * 1e7),
    homeDistance: Math.round(t.distance),
    homeDirection: 200,
    takeoffHeading: 40,
    travelled: Math.round(186000 + time * 2400),
    totalDistance: 128400,
    isBatteryFullAtStart: true,
    current,
    consumed: Math.round(t.drawn),
    remaining: Math.max(0, settings.batteryCapacity - Math.round(t.drawn)),
    consumedEnergy: Math.round(t.drawn * 14.8),
    efficiency: efficiencyAt(current, voltage, groundSpeed),
    milliohms: 18,
    rssi: Math.round(93 + 4 * t.wave(7)),
    rssiDbm: Math.round(-67 + 6 * t.wave(7)),
    antenna: t.cycle(2, 4),
    signalToNoise: Math.round(3 + 3 * t.wave(8)),
    linkQuality: Math.round(97 + 2 * t.wave(5)),
    downlinkQuality: Math.round(94 + 4 * t.wave(6)),
    radioRate: 2,
    radioBand: '2G4',
    radioMode: '150HZ',
    radioPower: 250,
    downlinkPower: 100,
    throttle: Math.round(t.throttle),
    shownThrottle: Math.round(t.throttle),
    isThrottleAutomatic: true,
    escRpm: Math.round(8400 + t.throttle * 60),
    escTemperature: Math.round(480 + 40 * t.wave(20)),
    imuTemperature: 380,
    barometerTemperature: 310,
    isArmed: true,
    mode: ' WP ',
    message: { text: `TO WP 3/8 (${distance(WAYPOINT_DISTANCE * 100, settings, 3)})` },
    mission: 'M1       ',
    onTime: t.flightTime + 147,
    flightTime: t.flightTime,
    remainingFlightTime: 900 - (t.flightTime % 600),
    glideTime: t.climb < 0 ? Math.round(altitude / Math.max(1, -t.climb * 100)) : 0,
    remainingDistance: Math.round(9400 - time * 20),
    glideslope: t.climb < 0 ? groundSpeed / (-t.climb * 100) : null,
    date: new Date(2026, 5, 14, 0, 0, t.clock),
    courseHold: null,
    crossTrack: Math.round(1200 + 900 * t.wave(9)),
    isAltitudeAdjusted: false,
    hasWind: true,
    wind: { speed: 330, direction: 60, vertical: Math.round(40 * t.wave(9)) },
    vtx: { band: 'R', channel: '7', power: '2' },
    switches: [5, 6, 7, 8].map((period) => Math.round(1500 + 500 * t.wave(period))),
    panOffset: 0,
    profile: 1,
    logNumber: 12,
    craftName: 'fpvdev',
    pilotName: 'pilot',
    planes: 1,
    plane: {
      distance: Math.round(420000 + 180000 * t.wave(28)),
      verticalDistance: 21000,
      direction: 75,
      heading: 210,
      speed: 5200,
      kind: 'LIGHT',
    },
    peers: [
      { distance: 640, altitude: 24, direction: 150, heading: t.cycle(360, 0.1), signal: 4 },
      { distance: 1240, altitude: -18, direction: 320, heading: 90, signal: t.cycle(5) },
    ],
    waypoints: [
      {
        number: 3,
        distance: WAYPOINT_DISTANCE,
        altitude: 10,
        direction: Math.trunc(t.heading) + 12,
      },
      { number: 4, distance: 510, altitude: 20, direction: Math.trunc(t.heading) - 25 },
      { number: 5, distance: 830, altitude: -15, direction: Math.trunc(t.heading) + 40 },
    ],
    fence: {
      distance: Math.round(64000 + 12000 * t.wave(18)),
      verticalDistance: 9000,
      direction: 120,
    },
    temperatures: Array.from({ length: 8 }, (_, i) => 240 + i * 30),
    burstTime: 10,
    variables: Array.from({ length: 8 }, (_, i) => i + 1),
    conditions: Array.from({ length: 64 }, () => 1),
  }
}

const CHANGES: Record<SceneId, Partial<Readings>> = {
  flight: {},
  warnings: {
    ...batteryAt(CELLS * (EMPTY_CELL - 5)),
    rssi: 12,
    rssiDbm: -118,
    linkQuality: 41,
    downlinkQuality: 32,
    signalToNoise: -14,
    hasFix: false,
    satellites: 3,
    hasAirspeed: false,
    escTemperature: 940,
    remainingFlightTime: 0,
    remainingDistance: 0,
    mode: '!FS!',
    message: { text: '!RC RX LINK LOST!', isBlinking: true },
  },
  ground: {
    ...batteryAt(CELLS * 418),
    roll: 0,
    pitch: 0,
    altitude: 0,
    altitudeAboveSea: 40800,
    verticalSpeed: 0,
    groundSpeed: 0,
    maxGroundSpeed: 0,
    airspeed: 0,
    maxAirspeed: 0,
    max3dSpeed: 0,
    gForce: 100,
    gForceAxes: [0, 0, 100],
    hasFix: false,
    hasHome: false,
    satellites: 0,
    hdop: 999,
    latitude: 0,
    longitude: 0,
    homeDistance: 0,
    travelled: 0,
    current: 60,
    consumed: 4,
    consumedEnergy: 60,
    throttle: 0,
    shownThrottle: 0,
    isThrottleAutomatic: false,
    escRpm: 0,
    isArmed: false,
    mode: 'ACRO',
    message: { text: 'UNABLE TO ARM' },
    mission: 'WP CNT> 8',
    flightTime: 0,
    glideTime: 0,
    glideslope: null,
    crossTrack: null,
    hasWind: false,
    wind: { speed: 0, direction: 0, vertical: 0 },
    planes: 0,
    plane: null,
    peers: [],
    waypoints: [],
    fence: null,
  },
}

/** What the sensors read at a moment of the sample flight. */
export const readingsAt = (time: number, scene: SceneId, settings: Settings): Readings => ({
  ...flightAt(time, settings),
  ...CHANGES[scene],
})

/** The longest texts that the elements usually have. */
export const widestReadings = (settings: Settings): Readings => ({
  ...flightAt(0, settings),
  roll: -1234,
  pitch: -567,
  altitude: -123456,
  altitudeAboveSea: 234567,
  verticalSpeed: -1234,
  groundSpeed: 4567,
  maxGroundSpeed: 4567,
  airspeed: 4567,
  maxAirspeed: 4567,
  max3dSpeed: 4567,
  gForceAxes: [-123, -234, -345],
  satellites: 32,
  latitude: -891234567,
  longitude: -1791234567,
  homeDistance: 12345,
  travelled: 1234567,
  current: 12050,
  consumed: 12345,
  consumedEnergy: 123456,
  rssi: 100,
  rssiDbm: -110,
  signalToNoise: -12,
  linkQuality: 100,
  downlinkQuality: 100,
  radioPower: 1000,
  throttle: 100,
  shownThrottle: 100,
  escRpm: 29999,
  escTemperature: 1000,
  imuTemperature: -100,
  barometerTemperature: -100,
  flightTime: 9000,
  onTime: 9000,
  crossTrack: 123400,
  variables: Array.from({ length: 8 }, () => -12345),
  conditions: Array.from({ length: 64 }, () => 12345),
})
