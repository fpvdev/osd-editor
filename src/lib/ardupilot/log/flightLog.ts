import { toSource } from '../../device/reading'
import { shorten } from '../../mavlink/paramFile'
import { checkScreens, ParamsError } from '../file'
import type { Params } from '../params'
import { GPS_STATUS, type Sensors } from '../sensors'

import { clockRate } from './clock'
import { readTables, type LogTable, type LogTables } from './dataflash'
import { bearing, distance } from './location'
import { firmwareText, sentMessages, stateOf, switchSeries } from './messages'
import { MANUAL, modeName, modeSpans, vehicleOf, type ModeSpan } from './modes'
import {
  filterTable,
  indexAt,
  instanceOf,
  joinSeries,
  seriesOf,
  smoothAngleAt,
  smoothAt,
  tableOf,
  valueAt,
  type Series,
} from './series'
import { countStatistics } from './statistics'
import { createSteadyAngle } from './steadyAngle'

const MESSAGES = [
  'ARM',
  'ARSP',
  'ATT',
  'AETR',
  'BARO',
  'BAT',
  'CTUN',
  'ERR',
  'ESC',
  'EV',
  'GPS',
  'MISE',
  'MODE',
  'MSG',
  'NTUN',
  'ORGN',
  'PARM',
  'POS',
  'RCI2',
  'RCIN',
  'RFND',
  'RPM',
  'RSSI',
  'STAT',
  'TERR',
  'XKF1',
  'XKF2',
] as const

const RADIANS = Math.PI / 180

const HOME = 1
const FACING_DOWN = 25
const RANGE_IS_GOOD = 4
const TERRAIN_IS_KNOWN = 2
const FENCE_ERRORS = 9
const LAST_NAVIGATION_COMMAND = 95
const FLAP_FUNCTIONS = [2, 3]
const PERCENT_UNKNOWN = 255
/** 32000 centidegrees do not fit into the logged number and become negative. */
const NUMBER_RANGE = 65536
const EVENT = { armed: 10, disarmed: 11, landed: 18, notLanded: 28 }

/** The horizon is seen over the real one, so it has to be closer to the truth than the compass. */
const HORIZON_SLACK = 1 * RADIANS
const COMPASS_SLACK = 3 * RADIANS

/** An option of planes to show the pitch without PTCH_TRIM_DEG. */
const KEEPS_PITCH = 1 << 9

const GPS_EPOCH = 315964800
const LEAP_SECONDS = 18
const WEEK = 7 * 24 * 3600

/** Moments that can be recognized in a video. */
export interface Flight {
  armed: number
  takeoff: number | null
  /** The end of the log when the motors did not stop before it. */
  disarmed: number
}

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
}

function readParams(table: LogTable): Params {
  const { Name: names = [] } = table.texts
  const { Value: values = [] } = table.numbers

  return new Map(names.map((name, i) => [name, shorten(values[i])]))
}

/** Several records tell about arming, and each of them can be missing. */
function armedSeries(tables: LogTables): Series {
  const arming = tableOf(tables, 'ARM')
  const events = tableOf(tables, 'EV')
  const status = tableOf(tables, 'STAT')
  const messages = tableOf(tables, 'MSG')

  const { ArmState: arm = [] } = arming.numbers
  const { Id: ids = [] } = events.numbers
  const { Armed: states = [] } = status.numbers
  const { Message: texts = [] } = messages.texts

  return joinSeries([
    switchSeries(
      arming.times,
      arm.map((state) => state !== 0),
    ),
    switchSeries(
      events.times,
      ids.map((id) => stateOf(id, EVENT.armed, EVENT.disarmed)),
    ),
    switchSeries(
      status.times,
      states.map((state) => state !== 0),
    ),
    switchSeries(
      messages.times,
      texts.map((text) => stateOf(text, 'Throttle armed', 'Throttle disarmed')),
    ),
  ])
}

/** Only planes write whether they fly, and others write when they take off and land. */
function flyingSeries(tables: LogTables): Series {
  const flying = seriesOf(tableOf(tables, 'STAT'), 'isFlying')
  const events = tableOf(tables, 'EV')
  const { Id: ids = [] } = events.numbers

  return flying.times.length > 0
    ? flying
    : switchSeries(
        events.times,
        ids.map((id) => stateOf(id, EVENT.notLanded, EVENT.landed)),
      )
}

/** Whole seconds in the air. ArduPilot drops the rest of a second at every landing. */
function flightTimeAt({ times, values }: Series, time: number) {
  let total = 0
  let takeoff: number | null = null

  for (let i = 0; i < times.length && times[i] <= time; i++) {
    if (values[i] && takeoff === null) {
      takeoff = times[i]
    } else if (!values[i] && takeoff !== null) {
      total += Math.floor(times[i] - takeoff)
      takeoff = null
    }
  }

  return total + (takeoff === null ? 0 : Math.floor(time - takeoff))
}

/** The moments when a switch is turned. */
const turns = ({ times, values }: Series, state: number) =>
  times.filter((_, i) => values[i] === state && (values[i - 1] ?? 0) !== state)

function findFlights(armed: Series, flying: Series, end: number): Flight[] {
  const stops = turns(armed, 0)
  const takeoffs = turns(flying, 1)

  return turns(armed, 1).map((start) => {
    const disarmed = stops.find((stop) => stop > start) ?? end
    const takeoff = takeoffs.find((time) => time >= start && time < disarmed) ?? null

    return { armed: start, takeoff, disarmed }
  })
}

const lengthOf = ({ armed, disarmed }: Flight) => disarmed - armed

function readFlight(tables: LogTables): FlightLog {
  const table = (name: (typeof MESSAGES)[number]) => tableOf(tables, name)
  const params = readParams(table('PARM'))
  const setting = (name: string) => params.get(name) ?? 0

  checkScreens(params)

  const vehicle = vehicleOf(firmwareText(table('MSG')))
  const isPlane = vehicle === 'plane'

  const attitude = table('ATT')
  const roll = seriesOf(attitude, 'Roll')
  const pitch = seriesOf(attitude, 'Pitch')
  const yaw = seriesOf(attitude, 'Yaw')

  const keepsPitch = !isPlane || (setting('FLIGHT_OPTIONS') & KEEPS_PITCH) !== 0
  const pitchTrim = params.get('PTCH_TRIM_DEG') ?? setting('TRIM_PITCH_CD') / 100

  const position = table('POS')
  const latitude = seriesOf(position, 'Lat')
  const longitude = seriesOf(position, 'Lng')
  const altitude = seriesOf(position, 'RelHomeAlt')

  const origins = table('ORGN')
  const home = filterTable(origins, (i) => origins.numbers.Type[i] === HOME)
  const homeLatitude = seriesOf(home, 'Lat')
  const homeLongitude = seriesOf(home, 'Lng')

  const gps = instanceOf(table('GPS'), 0)
  const gpsStatus = seriesOf(gps, 'Status')
  const gpsSatellites = seriesOf(gps, 'NSats')
  const gpsHdop = seriesOf(gps, 'HDop')
  const gpsLatitude = seriesOf(gps, 'Lat')
  const gpsLongitude = seriesOf(gps, 'Lng')
  const gpsSpeed = seriesOf(gps, 'Spd')
  const gpsCourse = seriesOf(gps, 'GCrs')
  const gpsDown = seriesOf(gps, 'VZ')

  const filter = instanceOf(table('XKF1'), 0)
  const north = seriesOf(filter, 'VN')
  const east = seriesOf(filter, 'VE')
  const down = seriesOf(filter, 'VD')
  const hasFilter = north.times.length > 0

  const wind = instanceOf(table('XKF2'), 0)
  const windNorth = seriesOf(wind, 'VWN')
  const windEast = seriesOf(wind, 'VWE')

  const [battery, battery2] = [0, 1].map((i) => instanceOf(table('BAT'), i))
  const voltage = seriesOf(battery, 'Volt')
  const restingVoltage = seriesOf(battery, 'VoltR')
  const current = seriesOf(battery, 'Curr')
  const consumed = seriesOf(battery, 'CurrTot')
  const percent = seriesOf(battery, 'RemPct')
  const voltage2 = seriesOf(battery2, 'Volt')
  const current2 = seriesOf(battery2, 'Curr')
  const consumed2 = seriesOf(battery2, 'CurrTot')

  const [airspeed1, airspeed2] = [0, 1].map((i) => instanceOf(table('ARSP'), i))
  const tuning = table('CTUN')
  const estimate = seriesOf(tuning, 'As')
  const estimateType = seriesOf(tuning, 'AsT')
  const throttle = seriesOf(tuning, 'ThO')
  const [barometer1, barometer2] = [0, 1].map((i) => instanceOf(table('BARO'), i))

  const mode = seriesOf(table('MODE'), 'Mode')
  const navigation = table('NTUN')

  // Planes do not send new values to the OSD in the manual mode.
  const steered = filterTable(
    navigation,
    (i) => !isPlane || valueAt(mode, navigation.times[i], MANUAL) !== MANUAL,
  )

  const commands = table('MISE')
  const waypoints = filterTable(commands, (i) => commands.numbers.CId[i] <= LAST_NAVIGATION_COMMAND)

  const signal = table('RSSI')
  const ranges = table('RFND')
  const range = filterTable(ranges, (i) => ranges.numbers.Orient?.[i] === FACING_DOWN)
  const terrain = table('TERR')
  const errors = table('ERR')
  const fence = filterTable(errors, (i) => errors.numbers.Subsys[i] === FENCE_ERRORS)
  const escs = instanceOf(table('ESC'), Math.max(0, setting('OSD1_ESC_IDX') - 1))
  const hasEsc = escs.times.length > 0
  const rpm = seriesOf(instanceOf(table('RPM'), 0), 'RPM')
  const flap = seriesOf(table('AETR'), 'Flap')

  const hasFlap = [...params].some(
    ([name, value]) => /^SERVO\d+_FUNCTION$/.test(name) && FLAP_FUNCTIONS.includes(value),
  )

  const channels = [table('RCIN'), table('RCI2')]
  const messages = sentMessages(table('MSG'))
  const armed = armedSeries(tables)
  const flying = flyingSeries(tables)
  const isArmedAt = (time: number) => indexAt(armed.times, time) >= 0 && valueAt(armed, time, 0) > 0

  const allTimes = [...tables.values()].flatMap(({ times }) => [times[0], times.at(-1)])
  const known = allTimes.filter((time) => time !== undefined)
  const start = attitude.times[0]
  const end = Math.max(...known)

  const placeAt = (time: number) => ({
    latitude: smoothAt(latitude, time, 0),
    longitude: smoothAt(longitude, time, 0),
  })

  const homeAt = (time: number) => ({
    latitude: valueAt(homeLatitude, time, 0),
    longitude: valueAt(homeLongitude, time, 0),
  })

  const hasHome = homeLatitude.times.length > 0 && latitude.times.length > 0
  const homeDistanceAt = (time: number) => (hasHome ? distance(placeAt(time), homeAt(time)) : 0)

  function velocityAt(time: number) {
    if (hasFilter) {
      return {
        velocityNorth: smoothAt(north, time, 0),
        velocityEast: smoothAt(east, time, 0),
        velocityDown: smoothAt(down, time, 0),
      }
    }

    const speed = smoothAt(gpsSpeed, time, 0)
    const course = smoothAngleAt(gpsCourse, time) * RADIANS

    return {
      velocityNorth: speed * Math.cos(course),
      velocityEast: speed * Math.sin(course),
      velocityDown: smoothAt(gpsDown, time, 0),
    }
  }

  function airspeedAt(time: number) {
    const sensor = (table: LogTable) => ({
      isHealthy: valueAt(seriesOf(table, 'H'), time, 0) > 0,
      speed: smoothAt(seriesOf(table, 'Airspeed'), time, 0),
    })

    const first = sensor(airspeed1)
    const second = sensor(airspeed2)
    const hasEstimate = estimate.times.length > 0

    return {
      hasAirspeed: hasEstimate ? valueAt(estimateType, time, 1) > 0 : first.isHealthy,
      airspeed: hasEstimate ? smoothAt(estimate, time, 0) : first.speed,
      hasAirspeed1: first.isHealthy,
      airspeed1: first.speed,
      hasAirspeed2: second.isHealthy,
      airspeed2: second.speed,
      airspeedTemperature: valueAt(seriesOf(airspeed1, 'Temp'), time, 0),
    }
  }

  function throttleAt(time: number) {
    const value = valueAt(throttle, time, 0)

    if (!isPlane) {
      return Math.trunc(value * 100)
    }

    return Math.trunc(Math.min(100, Math.max(setting('THR_MIN') < 0 ? -100 : 0, value)))
  }

  function waypointAt(time: number) {
    const logged = valueAt(seriesOf(steered, 'TBrg'), time, 0)
    const centidegrees = logged < -18000 ? logged + NUMBER_RANGE : logged

    return {
      waypointNumber: valueAt(seriesOf(waypoints, 'CNum'), time, 0),
      waypointDistance: smoothAt(seriesOf(steered, 'Dist'), time, 0),
      // The OSD gets whole degrees.
      waypointBearing: Math.trunc(centidegrees / 100) * 100,
      crosstrack: smoothAt(seriesOf(steered, 'XT'), time, 0),
    }
  }

  function clockAt(time: number) {
    const i = Math.max(0, indexAt(gps.times, time))
    const week = gps.numbers.GWk?.[i] ?? 0
    const seconds = (gps.numbers.GMS?.[i] ?? 0) / 1000 + time - (gps.times[i] ?? 0)
    const local = GPS_EPOCH - LEAP_SECONDS + week * WEEK + seconds + setting('BRD_RTC_TZ_MIN') * 60

    return {
      hasClock: week > 0,
      hour: Math.floor(local / 3600) % 24,
      minute: Math.floor(local / 60) % 60,
    }
  }

  function messageAt(time: number) {
    const i = indexAt(messages.times, time)

    return i < 0
      ? { message: '', messageAge: Infinity }
      : {
          message: messages.texts.Message[i].slice(0, 50),
          messageAge: Math.floor((time - messages.times[i]) * 1000),
        }
  }

  const statisticsAt = countStatistics(start, end, (time) => {
    const { velocityNorth, velocityEast } = velocityAt(time)

    return {
      isArmed: isArmedAt(time),
      speed: Math.hypot(velocityNorth, velocityEast),
      homeDistance: homeDistanceAt(time),
      altitude: smoothAt(altitude, time, 0),
      current: valueAt(current, time, 0) || 0,
    }
  })

  const rollAt = (time: number) => smoothAngleAt(roll, time) * RADIANS
  const pitchAt = (time: number) =>
    (smoothAngleAt(pitch, time) - (keepsPitch ? 0 : pitchTrim)) * RADIANS
  const yawAt = (time: number) => smoothAngleAt(yaw, time) * RADIANS

  const sensorsAt = (time: number): Sensors => {
    const signalQuality = valueAt(seriesOf(signal, 'RXLQ'), time, -1)
    const load = valueAt(current, time, NaN)
    const used = valueAt(consumed, time, NaN)
    const left = valueAt(percent, time, PERCENT_UNKNOWN)

    return {
      roll: rollAt(time),
      pitch: pitchAt(time),
      yaw: yawAt(time),
      altitude: smoothAt(altitude, time, 0),
      hasVelocity: hasFilter || gpsSpeed.times.length > 0,
      ...velocityAt(time),
      climbRate: smoothAt(seriesOf(barometer1, 'CRt'), time, 0),
      hasHome,
      homeDistance: homeDistanceAt(time),
      homeBearing: hasHome ? bearing(placeAt(time), homeAt(time)) : 0,
      ...airspeedAt(time),
      canStall: false,
      stallAirspeed: 0,
      windNorth: valueAt(windNorth, time, 0),
      windEast: valueAt(windEast, time, 0),
      windDown: 0,
      voltage: valueAt(voltage, time, 0),
      voltage2: valueAt(voltage2, time, 0),
      restingVoltage: valueAt(restingVoltage, time, 0),
      hasPercent: left <= 100,
      percent: left <= 100 ? left : 0,
      hasCurrent: !Number.isNaN(load),
      current: load || 0,
      current2: valueAt(current2, time, 0) || 0,
      hasConsumed: !Number.isNaN(used),
      consumed: used || 0,
      consumed2: valueAt(consumed2, time, 0) || 0,
      rssi: valueAt(seriesOf(signal, 'RXRSSI'), time, 0),
      linkQuality: signalQuality,
      satellites: valueAt(gpsSatellites, time, 0),
      gpsStatus: valueAt(gpsStatus, time, GPS_STATUS.none),
      hdop: Math.round(valueAt(gpsHdop, time, 99.99) * 100),
      latitude: valueAt(gpsLatitude, time, 0),
      longitude: valueAt(gpsLongitude, time, 0),
      ...waypointAt(time),
      flightTime: flightTimeAt(flying, time),
      throttle: throttleAt(time),
      hasRpm: rpm.times.length > 0,
      rpm: valueAt(rpm, time, 0),
      hasEsc,
      escTemperature: valueAt(seriesOf(escs, 'Temp'), time, 0) * 100,
      escRpm: valueAt(seriesOf(escs, 'RPM'), time, 0),
      escCurrent: valueAt(seriesOf(escs, 'Curr'), time, 0) || 0,
      ...statisticsAt(time),
      temperature: valueAt(seriesOf(barometer1, 'Temp'), time, 0),
      temperature2: valueAt(seriesOf(barometer2, 'Temp'), time, 0),
      ...clockAt(time),
      vtxPower: setting('VTX_POWER'),
      isVtxInPit: (setting('VTX_OPTIONS') & 1) !== 0,
      isVtxReady: true,
      hasTerrain: valueAt(seriesOf(terrain, 'Status'), time, 0) === TERRAIN_IS_KNOWN,
      terrainAltitude: smoothAt(seriesOf(terrain, 'CHeight'), time, 0),
      isFenceEnabled: setting('FENCE_ENABLE') !== 0,
      isFenceBreached:
        indexAt(fence.times, time) >= 0 && valueAt(seriesOf(fence, 'ECode'), time, 0) !== 0,
      hasRangefinder: valueAt(seriesOf(range, 'Stat'), time, 0) === RANGE_IS_GOOD,
      rangefinder: valueAt(seriesOf(range, 'Dist'), time, 0),
      hasFlap,
      flap: valueAt(flap, time, 0),
      isArmed: isArmedAt(time),
      mode: modeName(vehicle, valueAt(mode, time, MANUAL)),
      ...messageAt(time),
      callsign: '',
      radioPower: 0,
      radioRssi: -1,
      radioSnr: -128,
      radioAntenna: -1,
      radioQuality: -1,
      radioMode: 0,
    }
  }

  const channelAt = (channel: number, time: number) => {
    const column = channels.map((table) => seriesOf(table, `C${channel}`))

    return valueAt(column.find(({ times }) => times.length > 0) ?? column[0], time, 0)
  }

  const flights = findFlights(armed, flying, end)
  const [longest] = flights.toSorted((a, b) => lengthOf(b) - lengthOf(a))

  return {
    source: toSource(params),
    params,
    start,
    end,
    clockRate: clockRate(gps),
    flights,
    modes: modeSpans(vehicle, mode, start, end),
    armedFrom: longest?.armed ?? start,
    isArmedAt,
    highestVoltage: voltage.values.reduce((highest, value) => Math.max(highest, value), 0),
    channelAt,
    sensorsAt,
    rollAt,
    steadyRollAt: createSteadyAngle({ angleAt: rollAt, start, end, slack: HORIZON_SLACK }),
    steadyPitchAt: createSteadyAngle({ angleAt: pitchAt, start, end, slack: HORIZON_SLACK }),
    steadyYawAt: createSteadyAngle({ angleAt: yawAt, start, end, slack: COMPASS_SLACK }),
  }
}

/** Reads a log of ArduPilot. */
export function readLog(buffer: ArrayBuffer): FlightLog {
  const tables = readTables(buffer, MESSAGES)

  if (!tables.get('PARM')?.times.length) {
    throw new ParamsError('This is not a log of ArduPilot. Choose a .bin file from its SD card.')
  }

  if (!tables.get('ATT')?.times.length) {
    throw new ParamsError('There is no flight in this log.')
  }

  return readFlight(tables)
}
