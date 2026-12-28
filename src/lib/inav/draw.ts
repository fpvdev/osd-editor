/*
 * Draws the OSD exactly as INAV does.
 * Ported from osd.c, osd_grid.c, osd_hud.c and osd_utils.c of INAV 9.1
 * (https://github.com/iNavFlight/inav), licensed under GPL-3.0-or-later.
 */
import { clamp } from '../numbers'
import { roundEven, spaces, zeros, type Drawing, type Part } from '../osd/firmware'

import { drawCustomElement } from './customElements'
import type { ElementId } from './elements'
import {
  altitude,
  arrow,
  cardinal,
  clock,
  coordinate,
  distance,
  formatNumber,
  hasPlainDigits,
  speed,
  symbol,
  time,
  toDistance,
  toFeet,
  toHeadingAngle,
  windSpeed,
  withUnit,
} from './format'
import { encodePlusCode } from './plusCode'
import type { Readings } from './readings'
import type { Settings, Units } from './settings'

export type Draw = (readings: Readings, settings: Settings) => Drawing

const { abs, fround, trunc } = Math

const DASHES = '---'

const blinking = (text: string, isBlinking: boolean): Part => ({ text, isBlinking })

const isLow = ({ battery }: Readings) => battery !== 'ok'

const isCurrentHigh = (current: number, { currentAlarm }: Settings) =>
  currentAlarm > 0 && current / 100 > currentAlarm

const batterySymbol = ({ percent }: Readings) => symbol('BATT_FULL', trunc((100 - percent) / 16.6))

function voltage(name: 'voltage' | 'restingVoltage' | 'cellVoltage' | 'restingCellVoltage'): Draw {
  return (readings, settings) => {
    const isCell = name === 'cellVoltage' || name === 'restingCellVoltage'
    const decimals = isCell ? 2 : settings.voltageDecimals
    const pointLength = hasPlainDigits(settings) ? 1 : 0
    const format = { length: decimals + (isCell ? 1 : 2) + pointLength, decimals }

    return blinking(
      batterySymbol(readings) + withUnit(readings[name], format, settings, 'VOLT'),
      isLow(readings),
    )
  }
}

function milliampHours(value: number, settings: Settings) {
  if (hasPlainDigits(settings)) {
    return spaces(value, 5) + symbol('MAH')
  }

  const format = { length: settings.consumptionDigits, scale: 1000, scaledDecimals: 2 }

  return withUnit(value * 100, format, settings, 'MAH', 'AH')
}

function temperature(
  icon: string,
  value: number,
  { units }: Settings,
  { min, max }: { min: number; max: number },
) {
  const isImperial = units === 'imperial'
  const shown = trunc((isImperial ? trunc((value * 9) / 5 + 320) : value) / 10)

  return [
    { text: symbol(icon) },
    {
      x: 1,
      text: spaces(shown, 3) + symbol(isImperial ? 'TEMP_F' : 'TEMP_C'),
      isBlinking: value <= min || value >= max,
    },
  ]
}

const watts = (hundredths: number, settings: Settings) =>
  withUnit(
    hundredths,
    { length: 3, decimals: 2, scale: 1000, scaledDecimals: 2 },
    settings,
    'WATT',
    'KILOWATT',
  )

const inDegrees = (icon: string, value: number, width = 3) =>
  symbol(icon) + spaces(value, width) + symbol('DEGREES')

const noDegrees = (icon: string, width = 3) => symbol(icon) + '-'.repeat(width) + symbol('DEGREES')

export const flightDirection = ({ isAirplane, course, yaw }: Readings) =>
  isAirplane ? trunc(fround(course * fround(0.01))) : trunc(yaw / 10)

function homeDirection(r: Readings, { minReturnDistance }: Settings): Drawing {
  if (!r.hasFix || !r.hasHome || !r.hasHeading) {
    return blinking(r.isArmed ? '-' : symbol('ARROW_UP'), true)
  }

  return r.homeDistance < minReturnDistance
    ? symbol('HOME_NEAR')
    : arrow(r.homeDirection - flightDirection(r) + r.panOffset)
}

/** Degrees, positive to the right. */
function homeError({ homeDirection: direction, isAirplane, course, yaw }: Readings) {
  const error = direction - (isAirplane ? course / 100 : yaw / 10)
  const turn = error < -180 ? 360 : 0

  return roundEven(error + (error > 180 ? -360 : turn))
}

const onTime = ({ onTime: seconds }: Readings) => time(seconds, 'ON_M', 'ON_H')

const flightTime = ({ flightTime: seconds, isArmed }: Readings, { timeAlarm }: Settings) =>
  blinking(
    time(seconds, 'FLY_M', 'FLY_H'),
    isArmed && timeAlarm > 0 && trunc(seconds / 60) >= timeAlarm,
  )

const throttle = (isScaled: boolean) => (r: Readings) => {
  if (!r.isArmed) {
    return `${symbol('THR')}DARM`
  }

  if ((isScaled || r.isThrottleAutomatic) && r.throttle <= 0) {
    return `${symbol('THR')}IDLE`
  }

  const icon = r.isThrottleAutomatic
    ? symbol('AUTO_THR0') + symbol('AUTO_THR1')
    : ` ${symbol('THR')}`

  return icon + spaces(r.throttle, 3)
}

const GAUGE_CELLS = [80, 60, 40, 20, 0]

const throttleGauge = ({ throttle: value }: Readings): Part[] =>
  GAUGE_CELLS.map((start, y) => {
    const filled = value - start
    const part = filled >= 10 ? 'HALF' : 'EMPTY'

    return { y, text: symbol(`THR_GAUGE_${filled >= 20 ? 'FULL' : part}`) }
  })

const SPEED_PER_ARROW = 50

/** Two arrows per cell, up in the first three cells and down in the last three. */
function vario({ verticalSpeed }: Readings): Part[] {
  const arrows = trunc(verticalSpeed / SPEED_PER_ARROW)
  const direction = arrows > 0 ? 'UP' : 'DOWN'
  const parts: Part[] = []

  for (let i = 0; i < 3; i++) {
    const count = Math.min(2, abs(arrows) - i * 2)

    if (count > 0) {
      parts.push({ y: arrows > 0 ? 2 - i : 2 + i, text: symbol(`VARIO_${direction}_${count}A`) })
    }
  }

  return parts
}

function verticalSpeed({ verticalSpeed: value }: Readings, settings: Settings) {
  const { units } = settings
  const format = { length: 3, decimals: 1 }

  if (units === 'aviation') {
    return withUnit(fround(value * 60) / fround(30.48), format, settings, '100FTM')
  }

  const isMetric = units === 'metric' || units === 'metric-mph'

  return withUnit(isMetric ? value : toFeet(value), format, settings, isMetric ? 'MS' : 'FTS')
}

const PER_DISTANCE: Record<Units, { meters: number; unit: string }> = {
  metric: { meters: 1000, unit: 'KM' },
  'metric-mph': { meters: 1000, unit: 'KM' },
  imperial: { meters: 1609.344, unit: 'MI' },
  uk: { meters: 1609.344, unit: 'MI' },
  aviation: { meters: 1852, unit: 'NM' },
}

const MIN_EFFICIENT_SPEED = 100

function chargePerDistance(r: Readings, settings: Settings) {
  const { meters, unit } = PER_DISTANCE[settings.units]
  const length = hasPlainDigits(settings) ? 4 : 3
  const icons = symbol(`MAH_${unit}_0`) + symbol(`MAH_${unit}_1`)
  const value = trunc(r.current / r.groundSpeed / 0.0036)

  if (!r.hasFix || r.groundSpeed <= MIN_EFFICIENT_SPEED || value <= 0) {
    return '-'.repeat(length) + icons
  }

  const { text, isScaled } = formatNumber(
    trunc(fround(value * fround(meters)) / 10),
    { length, scale: 1000, scaledDecimals: 2 },
    settings,
  )

  return text + (isScaled ? `${symbol(`AH_${unit}`)} ` : icons)
}

function energyPerDistance(r: Readings, settings: Settings) {
  const { meters, unit } = PER_DISTANCE[settings.units]
  const value = trunc(trunc((r.current * r.voltage) / 100) / r.groundSpeed / 0.0036)

  if (!r.hasFix || r.groundSpeed <= MIN_EFFICIENT_SPEED || value <= 0) {
    return DASHES + symbol(`WH_${unit}`)
  }

  return withUnit((value * meters) / 10000, { length: 3, decimals: 2 }, settings, `WH_${unit}`)
}

function climbEfficiency({ verticalSpeed: climb, current }: Readings, settings: Settings) {
  const { units } = settings
  const isMetric = units === 'metric' || units === 'metric-mph'
  const unit = isMetric ? 'M' : 'FT'
  const icons = symbol(`AH_V_${unit}_0`) + symbol(`AH_V_${unit}_1`)

  const value = trunc(current / (climb / 100))

  if (climb <= MIN_EFFICIENT_SPEED || value <= 0) {
    return DASHES + icons
  }

  const shown = isMetric ? value : value * 3.28084

  const format = { length: 3, scale: 1, decimals: 2, scaledDecimals: 2 }

  return formatNumber(shown, format, settings).text + icons
}

function odometer({ travelled, totalDistance }: Readings, settings: Settings) {
  const { meters, unit } = PER_DISTANCE[settings.units]
  const format = { length: 6, scale: 1, decimals: 1, scaledDecimals: 1, hasLeadingZeros: true }
  const value = fround(fround(travelled * fround(0.01)) + totalDistance)

  const shown = fround(fround(value / fround(meters)) * 100)

  return symbol('ODOMETER') + withUnit(shown, format, settings, unit)
}

function rpm({ escRpm }: Readings, settings: Settings) {
  const { rpmDigits } = settings

  if (escRpm === 0) {
    return symbol('RPM') + '-'.repeat(rpmDigits)
  }

  if (String(escRpm).length <= rpmDigits) {
    return symbol('RPM') + spaces(escRpm, rpmDigits)
  }

  const decimals = rpmDigits - 3
  const format = { length: rpmDigits - 1, decimals, scaledDecimals: decimals }

  return `${symbol('RPM') + formatNumber(trunc(escRpm / 10), format, settings).text}K`
}

function signalToNoise(
  { signalToNoise: value }: Readings,
  { signalToNoiseAlarm }: Settings,
): Drawing {
  if (value > signalToNoiseAlarm) {
    return ''
  }

  return value <= -10
    ? symbol('SNR') + spaces(value, 3) + symbol('DB')
    : `${symbol('SNR') + spaces(value, 2) + symbol('DB')} `
}

function linkQuality(
  { linkQuality: value, radioRate }: Readings,
  { linkQualityFormat, linkQualityAlarm }: Settings,
) {
  const scaled = radioRate >= 2 ? trunc(170 + (value * 130) / 100) : value
  const shown = spaces(linkQualityFormat === 3 ? scaled : value, 3)
  const mode = linkQualityFormat === 2 ? `${radioRate}:` : ''

  return blinking(symbol('LQ') + mode + shown, value < linkQualityAlarm)
}

const COMPASS = 'LELDLSLDLWLDLNLDLELDLSLDLWL'

const COMPASS_SYMBOLS: Record<string, string> = { L: 'LINE', D: 'DIVIDED_LINE' }

const compass = [...COMPASS]
  .map((letter) => symbol(`HEADING_${COMPASS_SYMBOLS[letter] ?? letter}`))
  .join('')

function headingGraph({ hasHeading, yaw }: Readings) {
  if (!hasHeading) {
    return (symbol('HEADING_LINE') + symbol('HEADING_DIVIDED_LINE')).repeat(5).slice(0, 9)
  }

  const degrees = trunc(yaw / 10)
  const start = trunc(((degrees >= 180 ? degrees - 360 : degrees) * 4 + 765) / 90) + 1

  return compass.slice(start, start + 9)
}

function rollSymbol(roll: number) {
  if (abs(roll) < 1) {
    return symbol('ROLL_LEVEL')
  }

  return symbol(roll < 0 ? 'ROLL_LEFT' : 'ROLL_RIGHT')
}

function pitchSymbol(pitch: number) {
  if (abs(pitch) < 1) {
    return 'P'
  }

  return symbol(pitch > 0 ? 'PITCH_DOWN' : 'PITCH_UP')
}

const angle = (decidegrees: number, settings: Settings) =>
  formatNumber(abs(decidegrees) * 10, { length: 3, decimals: 1 }, settings).text

const isWindUncertain = ({ hasWind, time: milliseconds }: Readings) =>
  !hasWind && trunc(milliseconds / 1000) % 4 < 2

function horizontalWind(r: Readings, settings: Settings) {
  const direction = toHeadingAngle(trunc(r.wind.direction - r.yaw / 10 + 22))

  return (
    symbol('WIND_HORIZONTAL') +
    symbol('DECORATION', trunc((direction * 2) / 90)) +
    windSpeed(r.wind.speed, settings, isWindUncertain(r))
  )
}

const verticalWind = (r: Readings, settings: Settings) =>
  symbol('WIND_VERTICAL') +
  symbol(`AH_DECORATION_${r.wind.vertical < 0 ? 'DOWN' : 'UP'}`) +
  windSpeed(abs(r.wind.vertical), settings, isWindUncertain(r))

function plane(r: Readings, settings: Settings): Drawing {
  const { planeWarning, planeAlert, altitudeDigits, hasPlaneDetails } = settings
  const isNear = r.plane && r.plane.distance > 0 && r.plane.distance < planeWarning * 100

  if (!r.plane || !isNear) {
    return ''
  }

  const turn = r.panOffset - flightDirection(r)
  const range = symbol('ADSB') + distance(r.plane.distance, settings, 3).slice(0, 4)
  const direction = r.hasHeading ? cardinal(r.plane.direction + turn, settings) : ' '
  const height = altitude(r.plane.verticalDistance, settings).slice(0, altitudeDigits + 2)
  const isBlinking = r.plane.distance < planeAlert * 100
  const summary = blinking(range + direction + height, isBlinking)

  if (!hasPlaneDetails) {
    return summary
  }

  const course = r.hasHeading ? arrow(r.plane.heading + turn) : ' '

  return [
    summary,
    { y: 1, text: r.plane.kind, isBlinking },
    { x: 6, y: 1, text: course },
    { x: 7, y: 1, text: speed(r.plane.speed, settings.units), isBlinking },
  ]
}

const PEER_SECONDS = 3

function peer(r: Readings, settings: Settings): Drawing {
  const { units } = settings

  if (!r.hasFix || !r.hasHeading || r.peers.length === 0) {
    return ''
  }

  const index = trunc(r.time / 1000 / PEER_SECONDS) % r.peers.length
  const shown = r.peers[index]
  const isMetric = units === 'metric' || units === 'metric-mph'
  const heading = toHeadingAngle(shown.heading - trunc(r.yaw / 10))
  const height = isMetric ? shown.altitude : trunc((shown.altitude * 100) / 30.48)
  const { value, scale } = toDistance(shown.distance * 100, units)

  return [
    {
      text:
        symbol('DECORATION', trunc((heading + 22) / 45) % 8) +
        String.fromCharCode(65 + index) +
        symbol(`HUD_SIGNAL_${shown.signal}`) +
        cardinal(shown.direction + r.panOffset - trunc(r.yaw / 10), settings),
    },
    { y: 1, text: formatNumber(value, { length: 4, scale, scaledDecimals: 3 }, settings).text },
    {
      y: 2,
      text:
        symbol(`AH_DECORATION_${shown.altitude >= 0 ? 'UP' : 'DOWN'}`) +
        spaces(abs(clamp(height, -999, 999)), 3),
    },
  ]
}

function message({ message: shown }: Readings): Drawing {
  if (!shown) {
    return ''
  }

  const text = shown.text.slice(0, MESSAGE_LENGTH)

  return {
    x: trunc((MESSAGE_LENGTH - text.length) / 2),
    text,
    isBlinking: shown.isBlinking,
  }
}

export const MESSAGE_LENGTH = 28

function altitudeWithAlarm(r: Readings, settings: Settings): Drawing {
  const { altitudeAlarm, negativeAltitudeAlarm } = settings
  const meters = r.altitude / 100
  const isHigh = altitudeAlarm > 0 && meters > altitudeAlarm
  const isDeep = negativeAltitudeAlarm > 0 && -meters > negativeAltitudeAlarm
  const text = altitude(r.altitude, settings)

  if (!r.isAltitudeAdjusted || r.isAirplane) {
    return blinking(text, isHigh || isDeep)
  }

  const blank = text.slice(0, 3).lastIndexOf(' ')
  const isMarked = blank >= 0 || trunc(r.time / 600) % 2 === 0

  return [
    blinking(text, isHigh || isDeep),
    ...(isMarked ? [{ x: Math.max(0, blank), text: symbol('TERRAIN_FOLLOWING') }] : []),
  ]
}

function switchIndicator(index: number): Draw {
  return ({ switches }, { switchNames, hasSwitchesFirst }) => {
    const value = switches[index]
    const upper = value > 1666 ? 'HIGH' : 'MID'
    const icon = symbol(`SWITCH_INDICATOR_${value < 1333 ? 'LOW' : upper}`)

    return hasSwitchesFirst ? icon + switchNames[index] : switchNames[index] + icon
  }
}

function panServo({ panOffset }: Readings, { hasPanDegrees }: Settings) {
  const offCenter = `OFFSET_${panOffset < 0 ? 'R' : 'L'}`
  const icon = symbol(`SERVO_PAN_IS_${panOffset === 0 ? 'CENTRED' : offCenter}`)

  return hasPanDegrees ? icon + spaces(abs(panOffset), 3) + symbol('DEGREES') : icon
}

/** Settings that can be changed in flight. Their values here are the defaults of INAV. */
const adjustable =
  (name: string, value: number, length = 3, decimals = 0): Draw =>
  (_, settings) => [
    { text: name },
    { x: name.length + 1, text: formatNumber(value * 100, { length, decimals }, settings).text },
  ]

/** The defaults for multirotors and for airplanes, which do not use some of them. */
const pids =
  (name: string, multirotor: number[], airplane?: number[]): Draw =>
  ({ isAirplane }) => {
    const values = isAirplane ? airplane : multirotor

    return values
      ? [{ text: name }, ...values.map((value, i) => ({ x: 4 + i * 4, text: spaces(value, 3) }))]
      : [{ text: name }, { x: 6, text: multirotor.map(() => '-').join('   ') }]
  }

const outputs =
  (name: string, decimals = 0): Draw =>
  (_, settings) => {
    const zero = formatNumber(0, { length: 4, decimals }, settings).text

    return `${name.padEnd(5)}${Array(4).fill(zero).join(' ')}`
  }

const upper = (name: string, fallback: string) => name.toUpperCase() || fallback

const globalVariable =
  (index: number): Draw =>
  ({ variables }) =>
    `G${index}:${spaces(variables[index], 5)}`

const NO_PLUS_CODE = '-'.repeat(8)

function plusCode({ hasFix, latitude, longitude }: Readings, settings: Settings) {
  const { plusCodeDigits, plusCodeStart } = settings
  const unknown = `${NO_PLUS_CODE}+${'-'.repeat(plusCodeDigits - NO_PLUS_CODE.length)}`

  return (hasFix ? encodePlusCode(latitude, longitude, plusCodeDigits) : unknown).slice(
    plusCodeStart,
  )
}

const LABEL_LENGTH = 4

function temperatureSensor(index: number): Draw {
  return ({ temperatures }, settings) => {
    const sensor = settings.temperatureSensors[index]
    const value = temperatures[index]
    const isImperial = settings.units === 'imperial'
    const unit = symbol(isImperial ? 'TEMP_F' : 'TEMP_C')
    const shown = trunc((isImperial ? trunc((value * 9) / 5 + 320) : value) / 10)

    const parts = (x: number, text: string) => [
      { text },
      { x, text: spaces(shown, 3) + unit, isBlinking: value <= sensor.min || value >= sensor.max },
    ]

    if (sensor.symbol > 0) {
      return parts(1, symbol('TEMP_SENSOR_FIRST', sensor.symbol - 1))
    }

    if (!sensor.label) {
      return parts(0, '')
    }

    const width = settings.isTemperatureAlignedRight ? sensor.label.length : LABEL_LENGTH

    return parts(width + 1, sensor.label.padEnd(LABEL_LENGTH + 1))
  }
}

const numbered = (prefix: string, count: number, first: number, draw: (index: number) => Draw) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, i) => [prefix.replace('#', String(i + first)), draw(i)]),
  ) as Partial<Record<ElementId, Draw>>

const temperatureSensors = numbered('TEMP_SENSOR_#_TEMPERATURE', 8, 0, temperatureSensor)
const customElements = numbered('CUSTOM_ELEMENT_#', 8, 1, drawCustomElement)

export const ELEMENTS: Partial<Record<ElementId, Draw>> = {
  RSSI_VALUE: ({ rssi }, { rssiAlarm }) =>
    blinking(
      symbol('RSSI') + (rssi < 100 ? spaces(rssi, 2) : `${symbol('MAX')} `),
      rssi < rssiAlarm,
    ),
  MAIN_BATT_VOLTAGE: voltage('voltage'),
  SAG_COMPENSATED_MAIN_BATT_VOLTAGE: voltage('restingVoltage'),
  MAIN_BATT_CELL_VOLTAGE: voltage('cellVoltage'),
  MAIN_BATT_SAG_COMPENSATED_CELL_VOLTAGE: voltage('restingCellVoltage'),
  ONTIME: onTime,
  FLYTIME: flightTime,
  ONTIME_FLYTIME: (r, settings) => (r.isArmed ? flightTime(r, settings) : onTime(r)),
  FLYMODE: ({ mode }) => mode,
  CRAFT_NAME: ({ craftName }) => upper(craftName, 'CRAFT_NAME'),
  PILOT_NAME: ({ pilotName }) => upper(pilotName, 'PILOT_NAME'),
  THROTTLE_POS: throttle(false),
  SCALED_THROTTLE_POS: throttle(true),
  VTX_CHANNEL: ({ vtx: { band, channel, power } }) => `CH:${band}${channel}:${power}`,
  VTX_POWER: ({ vtx }) => symbol('VTX_POWER') + vtx.power,
  CURRENT_DRAW: ({ current }, settings) =>
    blinking(
      withUnit(current, { length: 3, decimals: 2 }, settings, 'AMP'),
      isCurrentHigh(current, settings),
    ),
  MAH_DRAWN: (r, settings) => blinking(milliampHours(r.consumed, settings), isLow(r)),
  WH_DRAWN: (r, settings) =>
    blinking(withUnit(r.consumedEnergy / 10, { length: 3, decimals: 2 }, settings, 'WH'), isLow(r)),
  BATTERY_REMAINING_CAPACITY: (r, settings) => {
    if (settings.batteryCapacity === 0) {
      return `  NA${symbol('MAH')}`
    }

    return r.isBatteryFullAtStart
      ? blinking(milliampHours(r.remaining, settings), isLow(r))
      : `  NF${symbol('MAH')}`
  },
  BATTERY_REMAINING_PERCENT: (r) =>
    blinking(`${batterySymbol(r)}${spaces(r.percent, 3)}%`, isLow(r)),
  POWER_SUPPLY_IMPEDANCE: ({ milliohms }) => spaces(milliohms, 3) + symbol('MILLIOHM'),
  POWER: ({ current, voltage: volts }, settings) =>
    blinking(watts((current * volts) / 100, settings), isCurrentHigh(current, settings)),
  EFFICIENCY_MAH_PER_KM: chargePerDistance,
  EFFICIENCY_WH_PER_KM: energyPerDistance,
  CLIMB_EFFICIENCY: climbEfficiency,
  GPS_SPEED: ({ groundSpeed }, { units }) => speed(groundSpeed, units),
  GPS_MAX_SPEED: ({ maxGroundSpeed }, { units }) => symbol('MAX') + speed(maxGroundSpeed, units),
  NAV_MIN_GROUND_SPEED: ({ minGroundSpeed }, { units }) =>
    symbol('MIN_GROUND_SPEED') + speed(minGroundSpeed, units),
  '3D_SPEED': ({ groundSpeed, verticalSpeed: climb }, { units }) =>
    speed(Math.hypot(groundSpeed, climb), units, true),
  '3D_MAX_SPEED': ({ max3dSpeed }, { units }) => symbol('MAX') + speed(max3dSpeed, units, true),
  AIR_SPEED: ({ hasAirspeed, airspeed }, { units, minAirspeed, maxAirspeed }) =>
    blinking(
      symbol('AIR') + (hasAirspeed ? speed(airspeed, units) : '  X!'),
      !hasAirspeed ||
        (minAirspeed > 0 && airspeed < minAirspeed) ||
        (maxAirspeed > 0 && airspeed > maxAirspeed),
    ),
  AIR_MAX_SPEED: ({ maxAirspeed }, { units }) =>
    symbol('MAX') + symbol('AIR') + speed(maxAirspeed, units),
  GPS_SATS: ({ hasFix, satellites }) =>
    blinking(symbol('SAT_L') + symbol('SAT_R') + spaces(satellites, 2), !hasFix),
  GPS_HDOP: ({ hdop }, settings) => {
    const format = { length: hasPlainDigits(settings) ? 3 : 2, decimals: 1 }

    return symbol('HDP_L') + symbol('HDP_R') + formatNumber(hdop, format, settings).text
  },
  GPS_LAT: ({ latitude }, settings) => symbol('LAT') + coordinate(latitude, settings),
  GPS_LON: ({ longitude }, settings) => symbol('LON') + coordinate(longitude, settings),
  PLUS_CODE: plusCode,
  HOME_DIR: homeDirection,
  HOME_HEADING_ERROR: (r) =>
    symbol('HOME') +
    (r.hasHeading && r.hasFix ? inDegrees('HEADING', homeError(r), 4) : noDegrees('HEADING', 4)),
  HOME_DIST: ({ homeDistance }, settings) =>
    blinking(
      symbol('HOME') + distance(homeDistance * 100, settings, settings.distanceDigits),
      settings.distanceAlarm > 0 && homeDistance > settings.distanceAlarm,
    ),
  TRIP_DIST: ({ travelled }, settings) =>
    symbol('TOTAL') + distance(travelled, settings, settings.distanceDigits),
  ODOMETER: odometer,
  ALTITUDE: altitudeWithAlarm,
  ALTITUDE_MSL: ({ altitudeAboveSea }, settings) => altitude(altitudeAboveSea, settings),
  RANGEFINDER: ({ rangefinder }, settings) =>
    rangefinder < 0 ? DASHES : distance(rangefinder, settings, 3, 1),
  VARIO: vario,
  VERTICAL_SPEED_INDICATOR: verticalSpeed,
  HEADING: ({ hasHeading, yaw }) =>
    hasHeading ? inDegrees('HEADING', trunc(yaw / 10)) : noDegrees('HEADING'),
  HEADING_GRAPH: headingGraph,
  GROUND_COURSE: ({ hasHeading, course }) =>
    hasHeading ? inDegrees('GROUND_COURSE', trunc(course / 100)) : noDegrees('GROUND_COURSE'),
  AZIMUTH: ({ hasHeading, homeDirection: direction }) =>
    hasHeading ? inDegrees('AZIMUTH', toHeadingAngle(direction + 180)) : noDegrees('AZIMUTH'),
  COURSE_HOLD_ERROR: ({ courseHold, isArmed }) => {
    if (!isArmed) {
      return noDegrees('HEADING')
    }

    if (!courseHold) {
      return ''
    }

    return abs(courseHold.error) > 99
      ? `${symbol('HEADING')}>99${symbol('DEGREES')}`
      : inDegrees('HEADING', roundEven(courseHold.error))
  },
  COURSE_HOLD_ADJUSTMENT: ({ courseHold, isArmed }) => {
    if (!isArmed) {
      return noDegrees('HEADING', 4)
    }

    return courseHold?.adjustment ? inDegrees('HEADING', roundEven(courseHold.adjustment), 4) : ''
  },
  CROSS_TRACK_ERROR: ({ crossTrack }, settings) =>
    crossTrack === null ? '' : symbol('CROSS_TRACK_ERROR') + distance(crossTrack, settings, 3),
  ATTITUDE_ROLL: ({ roll }, settings) => rollSymbol(roll) + angle(roll, settings),
  ATTITUDE_PITCH: ({ pitch }, settings) => pitchSymbol(pitch) + angle(pitch, settings),
  GFORCE: ({ gForce }, settings) =>
    blinking(
      symbol('GFORCE') + formatNumber(gForce, { length: 3, decimals: 2 }, settings).text,
      gForce > settings.gForceAlarm * 100,
    ),
  GFORCE_X: gForceAxis(0),
  GFORCE_Y: gForceAxis(1),
  GFORCE_Z: gForceAxis(2),
  RTC_TIME: ({ date }) =>
    symbol('CLOCK') +
    [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => zeros(part, 2)).join(':'),
  MESSAGES: message,
  VERSION: () => 'INAV 9.1.0',
  WIND_SPEED_HORIZONTAL: horizontalWind,
  WIND_SPEED_VERTICAL: verticalWind,
  REMAINING_FLIGHT_TIME_BEFORE_RTH: ({ isArmed, remainingFlightTime }) =>
    isArmed
      ? blinking(
          time(remainingFlightTime, 'FLIGHT_MINS_REMAINING', 'FLIGHT_HOURS_REMAINING'),
          remainingFlightTime === 0,
        )
      : `${symbol('FLIGHT_MINS_REMAINING')}--:--`,
  REMAINING_DISTANCE_BEFORE_RTH: ({ isArmed, remainingDistance }, settings) => [
    { text: symbol('FLIGHT_DIST_REMAINING') },
    isArmed
      ? {
          x: 1,
          text: distance(remainingDistance * 100, settings, settings.distanceDigits),
          isBlinking: remainingDistance === 0,
        }
      : { x: 1, text: DASHES },
  ],
  GLIDESLOPE: ({ glideslope }, settings) =>
    symbol('GLIDESLOPE') +
    (glideslope !== null && glideslope > 0 && glideslope < 100
      ? formatNumber(fround(fround(glideslope) * 100), { length: 3, decimals: 2 }, settings).text
      : DASHES),
  GLIDE_TIME_REMAINING: ({ glideTime }) => {
    const hours = `${zeros(trunc(glideTime / 60), 2)}:`.slice(0, 3) + symbol('DECORATION').repeat(2)
    const shown = glideTime > 0 ? clock(glideTime) : '--:--'

    return symbol('GLIDE_MINS') + (glideTime >= 6000 ? hours : shown)
  },
  GLIDE_RANGE: ({ glideTime, groundSpeed }, settings) =>
    symbol('GLIDE_DIST') +
    (glideTime > 0 ? distance((glideTime * groundSpeed) | 0, settings, 3) : DASHES),
  RSSI_DBM: ({ rssiDbm, antenna }, { rssiDbmAlarm }) =>
    blinking(
      symbol(antenna === 0 ? 'RSSI' : '2RSS') + spaces(rssiDbm, 4) + symbol('DBM'),
      rssiDbmAlarm !== 0 && rssiDbm < rssiDbmAlarm,
    ),
  LQ_UPLINK: linkQuality,
  LQ_DOWNLINK: ({ downlinkQuality }, { linkQualityAlarm }) =>
    blinking(
      symbol('LQ') + spaces(downlinkQuality, 3) + symbol('AH_DECORATION_DOWN'),
      downlinkQuality < linkQualityAlarm,
    ),
  SNR_DB: signalToNoise,
  TX_POWER_UPLINK: ({ radioPower }) => spaces(radioPower, 4) + symbol('MW'),
  RX_POWER_DOWNLINK: ({ downlinkPower }) =>
    spaces(downlinkPower, 4) + symbol('MW') + symbol('AH_DECORATION_DOWN'),
  RX_BAND: ({ radioBand }) => symbol('RX_BAND') + radioBand.padEnd(4),
  RX_MODE: ({ radioMode }) => symbol('RX_MODE') + radioMode.padEnd(6),
  IMU_TEMPERATURE: ({ imuTemperature }, settings) =>
    temperature('IMU_TEMP', imuTemperature, settings, settings.temperature),
  BARO_TEMPERATURE: ({ barometerTemperature }, settings) =>
    temperature('BARO_TEMP', barometerTemperature, settings, settings.barometerTemperature),
  ESC_TEMPERATURE: ({ escTemperature }, settings) =>
    temperature('ESC_TEMP', escTemperature, settings, settings.escTemperature),
  ESC_RPM: rpm,
  THROTTLE_GAUGE: throttleGauge,
  RC_SOURCE: () => 'STD',
  MISSION: ({ mission }) => mission,
  BLACKBOX: ({ logNumber }) => symbol('BLACKBOX') + zeros(logNumber, 5),
  ACTIVE_PROFILE: ({ profile }) => symbol('PROFILE') + profile,
  SWITCH_INDICATOR_0: switchIndicator(0),
  SWITCH_INDICATOR_1: switchIndicator(1),
  SWITCH_INDICATOR_2: switchIndicator(2),
  SWITCH_INDICATOR_3: switchIndicator(3),
  PAN_SERVO_CENTRED: panServo,
  PILOT_LOGO: () =>
    symbol('PILOT_LOGO_SML_L') + symbol('PILOT_LOGO_SML_C') + symbol('PILOT_LOGO_SML_R'),
  ADSB_INFO: ({ planes, hasHeading }) => symbol('ADSB') + (hasHeading ? planes : 'H'),
  ADSB_WARNING: plane,
  FORMATION_FLIGHT: peer,
  ROLL_PIDS: pids('ROL', [40, 30, 23, 60], [5, 7, 0, 50]),
  PITCH_PIDS: pids('PIT', [40, 30, 23, 60], [5, 7, 0, 50]),
  YAW_PIDS: pids('YAW', [85, 45, 0, 60], [6, 10, 0, 60]),
  LEVEL_PIDS: pids('LEV', [20, 15, 75], [20, 5, 75]),
  POS_XY_PIDS: pids('PXY', [65, 0, 0], [75, 5, 8]),
  POS_Z_PIDS: pids('PZ', [50, 0, 0], [30, 5, 10]),
  VEL_XY_PIDS: pids('VXY', [40, 15, 100]),
  VEL_Z_PIDS: pids('VZ', [100, 50, 10]),
  HEADING_P: adjustable('HP', 60),
  BOARD_ALIGN_ROLL: adjustable('AR', 0, 4, 1),
  BOARD_ALIGN_PITCH: adjustable('AP', 0, 4, 1),
  RC_EXPO: adjustable('EXP', 70),
  RC_YAW_EXPO: adjustable('YEX', 20),
  THROTTLE_EXPO: adjustable('TEX', 0),
  PITCH_RATE: adjustable('SPR', 20),
  ROLL_RATE: adjustable('SRR', 20),
  YAW_RATE: adjustable('SYR', 20),
  MANUAL_RC_EXPO: adjustable('MEX', 35),
  MANUAL_RC_YAW_EXPO: adjustable('MYX', 20),
  MANUAL_PITCH_RATE: adjustable('MPR', 100),
  MANUAL_ROLL_RATE: adjustable('MRR', 100),
  MANUAL_YAW_RATE: adjustable('MYR', 100),
  NAV_FW_CRUISE_THR: adjustable('CRZ', 1400, 4),
  NAV_FW_PITCH2THR: adjustable('P2T', 10),
  FW_MIN_THROTTLE_DOWN_PITCH_ANGLE: adjustable('0TP', 0, 3, 1),
  NAV_FW_ALT_CONTROL_RESPONSE: adjustable('ACR', 40),
  NAV_FW_CONTROL_SMOOTHNESS: adjustable('CTL S', 0, 1),
  NAV_WP_MULTI_MISSION_INDEX: adjustable('WP NO', 1, 1),
  FW_LEVEL_TRIM: adjustable('LEVEL', 0, 3, 1),
  TPA_TIME_CONSTANT: adjustable('TPA TC', 2000, 4),
  TPA: () => [
    { text: 'TPA' },
    { x: 5, text: spaces(0, 3) },
    { y: 1, text: 'BP' },
    { x: 4, y: 1, text: '1500' },
  ],
  FW_ALT_PID_OUTPUTS: outputs('PZO', 1),
  FW_POS_PID_OUTPUTS: outputs('PXYO', 1),
  MC_VEL_X_PID_OUTPUTS: outputs('VXO'),
  MC_VEL_Y_PID_OUTPUTS: outputs('VYO'),
  MC_VEL_Z_PID_OUTPUTS: outputs('VZO'),
  MC_POS_XYZ_P_OUTPUTS: () => `POSO ${Array(3).fill(spaces(0, 4)).join(' ')}`,
  // The last row is written twice.
  DEBUG: () =>
    [0, 1, 2, 3, 3].map((row, y) => ({
      y,
      text: [row * 2, row * 2 + 1].map((i) => `[${i}]=${spaces(0, 8)}`).join(' '),
    })),
  GVAR_0: globalVariable(0),
  GVAR_1: globalVariable(1),
  GVAR_2: globalVariable(2),
  GVAR_3: globalVariable(3),
  PLIMIT_REMAINING_BURST_TIME: ({ burstTime }, settings) =>
    `${formatNumber(burstTime * 100, { length: 3, decimals: 1 }, settings).text}S`,
  PLIMIT_ACTIVE_CURRENT_LIMIT: ({ current }, settings) =>
    settings.currentLimit > 0
      ? blinking(
          withUnit(settings.currentLimit * 10, { length: 3, decimals: 2 }, settings, 'AMP'),
          current > settings.currentLimit * 10,
        )
      : '',
  PLIMIT_ACTIVE_POWER_LIMIT: ({ current, voltage: volts }, settings) =>
    settings.powerLimit > 0
      ? blinking(
          watts(settings.powerLimit * 10, settings),
          (current * volts) / 100 > settings.powerLimit * 10,
        )
      : '',
  MULTI_FUNCTION: ({ battery }) =>
    battery === 'ok' ? '' : blinking(battery === 'critical' ? 'VBATT LAND' : 'VBATT LOW ', true),
  ...temperatureSensors,
  ...customElements,
  COURSE_TO_FENCE: (r) =>
    r.fence && r.hasFix
      ? arrow(r.fence.direction - flightDirection(r) + r.panOffset)
      : blinking('-', r.fence !== null),
  H_DIST_TO_FENCE: ({ fence, hasFix }, settings) =>
    fence && hasFix ? `FD ${distance(fence.distance, settings, 3)}` : 'FD ---',
  V_DIST_TO_FENCE: ({ fence, hasFix }, settings) =>
    fence && hasFix
      ? [
          { x: 8, text: symbol('DECORATION', fence.verticalDistance < 0 ? 4 : 0) },
          { text: `FD${altitude(abs(fence.verticalDistance), settings)}` },
        ]
      : 'FD ---',
}

function gForceAxis(axis: 0 | 1 | 2): Draw {
  return ({ gForceAxes }, settings) => {
    const value = gForceAxes[axis]

    return blinking(
      symbol(`GFORCE_${'XYZ'[axis]}`) +
        formatNumber(value, { length: 4, decimals: 2 }, settings).text,
      value < settings.minAxisGForce * 100 || value > settings.maxAxisGForce * 100,
    )
  }
}
