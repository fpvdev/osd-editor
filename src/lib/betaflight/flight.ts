import type { SceneId } from '../osd/scenes'
import { simulate } from '../osd/telemetry'

import type { FlightMap, MapPoint, Readings } from './readings'
import type { Settings } from './settings'

const CELLS = 4
const WARNING_CELL_VOLTAGE = 350

const WARNINGS = {
  ok: null,
  warning: { text: 'LOW BATTERY', severity: 'warning' },
  critical: { text: ' LAND NOW', severity: 'critical' },
} as const

const LAP_SECONDS = 32

/** Decidegrees from the aircraft to the home point. */
const HOME_DIRECTION = 2000

const WAYPOINTS: MapPoint[] = [
  [12000, 26000],
  [34000, 52000],
  [62000, 34000],
  [48000, -6000],
  [16000, -24000],
]
const NEXT_WAYPOINT = 2

const TRAIL_STEP_SECONDS = 5
const TRAIL_TURN_DEGREES = 9

/** Where the aircraft was some steps ago, in meters from the home point. */
function positionAt(time: number, steps: number): MapPoint {
  const { distance } = simulate(Math.max(0, time - steps * TRAIL_STEP_SECONDS))
  const direction = ((HOME_DIRECTION / 10 + 180 - steps * TRAIL_TURN_DEGREES) * Math.PI) / 180

  return [distance * Math.sin(direction), distance * Math.cos(direction)]
}

function mapAt(time: number): FlightMap {
  const [east, north] = positionAt(time, 0)

  return {
    aircraft: [east * 100, north * 100],
    waypoints: WAYPOINTS,
    trail: [8, 7, 6, 5, 4, 3, 2, 1].map((steps) => positionAt(time, steps)),
    hiddenWaypoint: time % 1 < 0.5 ? NEXT_WAYPOINT : null,
    isScaleShown: false,
  }
}

/** What a battery reads at this voltage, given in hundredths of a volt. */
function batteryAt(voltage: number, { minCellVoltage }: Settings) {
  const cellVoltage = Math.trunc(voltage / CELLS)
  const isWarning = cellVoltage <= WARNING_CELL_VOLTAGE
  const alert = cellVoltage <= minCellVoltage ? 'critical' : 'warning'
  const battery: Readings['battery'] = isWarning ? alert : 'ok'

  return { voltage, cellVoltage, battery, warning: WARNINGS[battery] }
}

function flightAt(time: number, settings: Settings): Readings {
  const t = simulate(time)
  const current = Math.round(t.current * 100)
  const altitude = Math.round(t.altitude * 100)
  const lap = time % LAP_SECONDS
  const motor = t.throttle / 100

  return {
    ...batteryAt(Math.round(t.voltage * 100), settings),
    roll: Math.round((t.roll * 1800) / Math.PI),
    pitch: Math.round(-t.pitch * 10),
    yaw: Math.round(t.heading * 10) % 3600,
    gForce: t.load,
    altitude,
    altitudeAboveSea: altitude + 40800,
    verticalSpeed: Math.round(t.climb * 100),
    hasAltitude: true,
    groundSpeed: Math.round((t.speed / 3.6) * 100),
    hasAirspeed: true,
    airspeed: Math.round((t.speed / 3.6) * 100) + 200,
    hasFix: true,
    hadFix: true,
    hasHome: true,
    satellites: 14,
    pdop: 120,
    latitude: Math.round(t.latitude * 1e7),
    longitude: Math.round(t.longitude * 1e7),
    homeDistance: Math.round(t.distance),
    homeDirection: HOME_DIRECTION,
    flownDistance: Math.round(186000 + time * 2400),
    current,
    consumed: Math.round(t.drawn),
    wattHours: t.drawn * 0.0148,
    rssi: Math.round(93 + 4 * t.wave(7)),
    rssiDbm: Math.round(-52 + 6 * t.wave(7)),
    antenna: null,
    signalToNoise: Math.round(9 + 3 * t.wave(8)),
    linkQuality: Math.round(97 + 2 * t.wave(5)),
    radioMode: 7,
    radioPower: 250,
    throttle: Math.round(t.throttle),
    sticks: {
      roll: 0.9 * t.wave(5),
      pitch: 0.9 * t.wave(6),
      yaw: 0.6 * t.wave(9),
      throttle: motor * 2 - 1,
    },
    auxiliary: 50,
    motors: [5, 6, 7, 8].map((period) => motor + 0.12 * t.wave(period)),
    motorSpeeds: [5, 6, 7, 8].map((period) =>
      Math.round(12000 + t.throttle * 120 + 800 * t.wave(period)),
    ),
    escTemperature: Math.round(48 + 4 * t.wave(20)),
    coreTemperature: Math.round(44 + 3 * t.wave(20)),
    isArmed: true,
    isReady: true,
    isAntiGravityActive: t.climb > 5,
    isPositionHoldReady: true,
    isUpsideDownOnGround: false,
    mode: 'AIR ',
    onTime: t.flightTime + 147,
    flightTime: t.flightTime,
    armedTime: t.flightTime,
    launchTime: t.flightTime,
    date: new Date(2026, 5, 14, 0, 0, t.clock),
    lapTimes: { current: Math.round(lap * 1000), previous: 32418, bestThree: 98902 },
    logNumber: 12,
    flightCount: 256,
    craftName: 'fpvdev',
    pilotName: 'pilot',
    vtx: { band: 'R', channel: '7', power: '2' },
    adjustment: null,
    lidarDistance: 0,
    map: mapAt(time),
    waypoint: {
      number: 3,
      count: 8,
      latitude: 473769000,
      longitude: 85417000,
      altitude: 9000,
      distance: Math.round(230 + 120 * t.wave(33)),
      direction: Math.round(900 + 400 * t.wave(27)),
      seconds: 14,
    },
  }
}

const CHANGES: Record<SceneId, (settings: Settings) => Partial<Readings>> = {
  flight: () => ({}),
  warnings: (settings) => ({
    ...batteryAt(CELLS * (settings.minCellVoltage - 5), settings),
    rssi: 12,
    rssiDbm: -98,
    linkQuality: 41,
    hasFix: false,
    satellites: 3,
    signalToNoise: -4,
  }),
  ground: (settings) => ({
    ...batteryAt(CELLS * 418, settings),
    roll: 0,
    pitch: 0,
    gForce: 1,
    altitude: 0,
    altitudeAboveSea: 40800,
    verticalSpeed: 0,
    groundSpeed: 0,
    airspeed: 0,
    hasFix: false,
    hadFix: false,
    hasHome: false,
    satellites: 0,
    latitude: 0,
    longitude: 0,
    homeDistance: 0,
    flownDistance: 0,
    current: 60,
    consumed: 4,
    wattHours: 0.06,
    throttle: 0,
    sticks: { roll: 0, pitch: 0, yaw: 0, throttle: -1 },
    motors: [0, 0, 0, 0],
    motorSpeeds: [0, 0, 0, 0],
    isArmed: false,
    isAntiGravityActive: false,
    isPositionHoldReady: false,
    mode: 'ACRO',
    flightTime: 0,
    armedTime: 0,
    launchTime: 0,
    map: { ...mapAt(0), trail: [] },
    lapTimes: { current: 0, previous: 0, bestThree: 0 },
    logNumber: null,
    waypoint: null,
  }),
}

/** What the sensors read at a moment of the sample flight. */
export const readingsAt = (time: number, scene: SceneId, settings: Settings): Readings => ({
  ...flightAt(time, settings),
  ...CHANGES[scene](settings),
})

/** The longest texts that the elements usually have. */
export const widestReadings = (settings: Settings): Readings => ({
  ...flightAt(0, settings),
  roll: -1234,
  pitch: -567,
  gForce: 12.3,
  altitude: -123456,
  altitudeAboveSea: 234567,
  verticalSpeed: -1234,
  groundSpeed: 4567,
  airspeed: 4567,
  satellites: 32,
  pdop: 1200,
  latitude: -891234567,
  longitude: -1791234567,
  homeDistance: 12345,
  flownDistance: 1234567,
  current: 12050,
  consumed: 12345,
  wattHours: 123.4,
  rssi: 99,
  rssiDbm: -110,
  signalToNoise: -12,
  linkQuality: 300,
  radioPower: 1000,
  throttle: 100,
  auxiliary: 1000,
  motorSpeeds: [32000, 32000, 32000, 32000],
  escTemperature: 100,
  coreTemperature: 100,
  isAntiGravityActive: true,
  isUpsideDownOnGround: true,
  onTime: 9000,
  flightTime: 9000,
  armedTime: 9000,
  launchTime: 9000,
  logNumber: 999,
  flightCount: 9999,
  adjustment: { name: 'PITCH/ROLL P', value: 200 },
  lidarDistance: 900,
  waypoint: {
    number: 12,
    count: 20,
    latitude: -891234567,
    longitude: -1791234567,
    altitude: 123456,
    distance: 12345,
    direction: 3599,
    seconds: 3000,
  },
})
