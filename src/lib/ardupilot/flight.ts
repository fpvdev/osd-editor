import { simulate } from '../osd/telemetry'

import { param, type Params } from './params'
import { GPS_STATUS, type Sensors } from './sensors'

const FULL_CELL = 4.2
const LOW_CELL = 3.2
const EMPTY_CELL = 2.4
const FAILSAFE_CELL = 3.5
/** The value that ArduPilot has before it is set. */
const DEFAULT_LOW_VOLTAGE = 10.5
const USUAL_CELLS = 4
const MANY_CELLS = 6

/** The cells in the battery, or null when the parameters do not tell it. */
function findCells(params: Params) {
  const set = param(params, 'OSD_CELL_COUNT')

  if (set > 0) {
    return set
  }

  for (const name of ['MOT_BAT_VOLT_MAX', 'Q_M_BAT_VOLT_MAX', 'FWD_BAT_VOLT_MAX']) {
    const cells = Math.round(param(params, name) / FULL_CELL)

    if (cells > 0) {
      return cells
    }
  }

  const low = param(params, 'BATT_LOW_VOLT')

  return low === DEFAULT_LOW_VOLTAGE ? null : Math.round(low / FAILSAFE_CELL) || null
}

const cellsOf = (params: Params) => findCells(params) ?? USUAL_CELLS

/** What a charged battery has at the start. ArduPilot can count the cells by it. */
export const chargedVoltage = (params: Params) => (FULL_CELL - 0.05) * cellsOf(params)

/** Low enough for the warnings that make sense for this battery. */
function lowVoltage(params: Params) {
  const cells = cellsOf(params)

  const limits = [
    param(params, 'OSD_W_BATVOLT') - 0.3,
    (param(params, 'OSD_W_AVGCELLV') - 0.05) * cells,
  ]

  const reachable = limits.filter((limit) => limit >= EMPTY_CELL * cells)

  return Math.min(LOW_CELL * cells, ...reachable)
}

const MESSAGES = ['Mission: 4 WP', 'Reached waypoint #4, distance 12m, loitering', 'RTL: climbing']
const MESSAGE_SECONDS = 16

const wrap = (centidegrees: number) => ((centidegrees % 36000) + 36000) % 36000

function flightAt(time: number, params: Params): Sensors {
  const t = simulate(time)
  // The sample flight has a battery of four cells.
  const charged = chargedVoltage(params)
  const voltage = Math.min(charged, (t.voltage / 4) * cellsOf(params))
  const yaw = (t.heading * Math.PI) / 180
  const speed = t.speed / 3.6
  const course = yaw + 0.1 * t.wave(11)
  const homeBearing = 20000

  return {
    roll: t.roll,
    pitch: (t.pitch * Math.PI) / 180,
    yaw,
    altitude: t.altitude,
    hasVelocity: true,
    velocityNorth: speed * Math.cos(course),
    velocityEast: speed * Math.sin(course),
    velocityDown: -t.climb,
    climbRate: t.climb,
    hasHome: true,
    homeDistance: t.distance,
    homeBearing,
    hasAirspeed: true,
    airspeed: speed + 2,
    hasAirspeed1: true,
    airspeed1: speed + 2,
    hasAirspeed2: true,
    airspeed2: speed + 1.4,
    canStall: true,
    stallAirspeed: 11,
    windNorth: 3 + t.wave(19),
    windEast: -2,
    windDown: 0,
    voltage,
    voltage2: 5.1,
    restingVoltage: Math.min(charged, voltage + 0.1 * cellsOf(params)),
    hasPercent: true,
    percent: Math.round(t.battery * 100),
    hasCurrent: true,
    current: t.current,
    current2: 1.2,
    hasConsumed: true,
    consumed: t.drawn,
    consumed2: t.drawn / 10,
    rssi: 0.93 + 0.04 * t.wave(7),
    linkQuality: Math.round(97 + 2 * t.wave(5)),
    satellites: 14,
    gpsStatus: GPS_STATUS.fix3d,
    hdop: 72,
    latitude: Math.round(t.latitude * 1e7),
    longitude: Math.round(t.longitude * 1e7),
    waypointNumber: 4,
    waypointDistance: 230 + 120 * t.wave(33),
    waypointBearing: wrap(9000 + 4000 * t.wave(27)),
    crosstrack: 6 * t.wave(21),
    flightTime: t.flightTime,
    throttle: Math.round(t.throttle),
    hasRpm: true,
    rpm: 9000 + t.throttle * 40,
    hasEsc: true,
    escTemperature: 5100,
    escRpm: 12000 + t.throttle * 60,
    escCurrent: t.current / 4,
    maxSpeed: 31,
    maxCurrent: 48.6,
    maxAltitude: 125,
    maxDistance: 680,
    distance: 1860 + time * 24,
    temperature: 34,
    temperature2: 31,
    airspeedTemperature: 19,
    hasClock: true,
    hour: Math.floor(t.clock / 3600) % 24,
    minute: Math.floor(t.clock / 60) % 60,
    vtxPower: 1200,
    isVtxInPit: false,
    isVtxReady: true,
    hasTerrain: true,
    terrainAltitude: t.altitude - 4,
    isFenceEnabled: true,
    isFenceBreached: false,
    hasRangefinder: true,
    rangefinder: 7.5 + 3 * t.wave(15),
    hasFlap: true,
    flap: Math.max(0, 60 * t.wave(20)),
    isArmed: true,
    mode: 'CRUS',
    message: MESSAGES[Math.floor(time / MESSAGE_SECONDS) % MESSAGES.length],
    messageAge: Math.floor((time % MESSAGE_SECONDS) * 1000),
    callsign: 'FPVDEV',
    radioPower: 250,
    radioRssi: Math.round(65 + 5 * t.wave(9)),
    radioSnr: Math.round(9 + 3 * t.wave(8)),
    radioAntenna: t.cycle(2, 4),
    radioQuality: Math.round(97 + 2 * t.wave(5)),
    radioMode: 5,
  }
}

export const SCENES = [
  { id: 'flight', label: 'Flight', title: 'In flight' },
  { id: 'warnings', label: 'Warnings', title: 'Low battery, bad signal and other warnings' },
  { id: 'ground', label: 'Ground', title: 'On the ground, no GPS' },
] as const

export type SceneId = (typeof SCENES)[number]['id']

const CHANGES: Record<SceneId, (time: number, params: Params) => Partial<Sensors>> = {
  flight: () => ({}),
  warnings: (_, params) => ({
    voltage2: 4.4,
    percent: 6,
    rssi: 0.18,
    linkQuality: 22,
    satellites: 5,
    airspeed: 11.2,
    terrainAltitude: 3,
    isFenceBreached: true,
    isVtxReady: false,
    message: `Battery 1 is low ${lowVoltage(params).toFixed(2)}V used 4200 mAh`,
    voltage: lowVoltage(params),
    restingVoltage: lowVoltage(params) + 0.05 * cellsOf(params),
  }),
  ground: (time, params) => ({
    roll: 0.02,
    pitch: 0.05,
    altitude: 0,
    hasVelocity: false,
    velocityNorth: 0,
    velocityEast: 0,
    velocityDown: 0,
    climbRate: 0,
    hasHome: false,
    hasAirspeed: true,
    airspeed: 0.3,
    airspeed1: 0.3,
    airspeed2: 0,
    windNorth: 0,
    windEast: 0,
    voltage: chargedVoltage(params),
    restingVoltage: chargedVoltage(params),
    percent: 99,
    current: 0.6,
    consumed: 12,
    satellites: 0,
    gpsStatus: GPS_STATUS.noFix,
    hdop: 9999,
    latitude: 0,
    longitude: 0,
    flightTime: 0,
    throttle: 0,
    rpm: 0,
    escRpm: 0,
    escCurrent: 0,
    distance: 0,
    hasClock: false,
    hasTerrain: false,
    hasRangefinder: false,
    flap: 0,
    isArmed: false,
    mode: 'MANU',
    message: 'PreArm: GPS 1: Bad fix',
    messageAge: Math.floor((time % MESSAGE_SECONDS) * 1000),
  }),
}

/** Readings that make every element as wide as it gets in a real flight. */
export function widestSensors(params: Params): Sensors[] {
  const voltage = FULL_CELL * (findCells(params) ?? MANY_CELLS)

  const widest: Sensors = {
    ...flightAt(0, params),
    roll: 0,
    pitch: Math.PI / 2,
    yaw: Math.PI,
    altitude: 1999,
    velocityNorth: 60,
    velocityEast: 0,
    velocityDown: 12,
    homeDistance: 12345,
    airspeed: 60,
    airspeed1: 60,
    airspeed2: 60,
    windNorth: 30,
    voltage,
    voltage2: voltage,
    restingVoltage: voltage,
    percent: 100,
    current: 120.5,
    current2: 120.5,
    consumed: 12345,
    consumed2: 12345,
    rssi: 1,
    linkQuality: 100,
    hdop: 9999,
    latitude: -891234567,
    longitude: -1791234567,
    waypointNumber: 99,
    waypointDistance: 12345,
    crosstrack: 1234,
    flightTime: 9000,
    throttle: 100,
    rpm: 29999,
    escTemperature: 10000,
    escRpm: 29999,
    escCurrent: 99.9,
    maxSpeed: 60,
    maxCurrent: 120.5,
    maxAltitude: 1999,
    maxDistance: 12345,
    distance: 12345,
    temperature: 100,
    temperature2: 100,
    airspeedTemperature: 100,
    terrainAltitude: 1999,
    rangefinder: 40,
    flap: 100,
    message: 'M'.repeat(50),
    messageAge: 0,
    radioPower: 2000,
    radioRssi: 120,
    radioSnr: -20,
    radioQuality: 100,
  }

  const climbing = { velocityDown: -12, current: 2, crosstrack: -123.4 }

  return [widest, { ...widest, ...climbing, pitch: -Math.PI / 2 }]
}

/** What the sensors read at a moment of the sample flight. */
export const sensorsAt = (time: number, scene: SceneId, params: Params): Sensors => ({
  ...flightAt(time, params),
  ...CHANGES[scene](time, params),
})
