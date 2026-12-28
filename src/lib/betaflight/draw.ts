/*
 * Draws the OSD exactly as Betaflight does.
 * Ported from osd_elements.c, osd.c and osd_warnings.c of Betaflight 2026.12
 * (https://github.com/betaflight/betaflight), licensed under GPL-3.0-or-later.
 */
import { clamp } from '../numbers'
import type { DrawnElement } from '../osd/display'
import {
  roundEven,
  spaces,
  symbolText,
  toWrites,
  zeros,
  type Drawing,
  type Layout,
  type Part,
} from '../osd/firmware'

import { DRAWING_ORDER, type ElementId } from './elements'
import { drawNavMap } from './navMap'
import type { Readings } from './readings'
import type { Settings, Timer, Units } from './settings'

type Draw = (readings: Readings, settings: Settings, type: number) => Drawing

const symbol = symbolText('betaflight')
const { abs, trunc, fround } = Math

/** Font pages. */
export const SEVERITY = { normal: 0, info: 1, warning: 2, critical: 3 }

const FEET_PER_METER = 3.28084
const HYPHEN = '-'

const critical = (text: string, isCritical: boolean): Part =>
  isCritical ? { text, page: SEVERITY.critical, isBlinking: true } : { text }

/** The capacity of the battery replaces the common alarm. */
const capacityLimit = ({ batteryCapacity, capacityAlarm }: Settings) =>
  batteryCapacity || capacityAlarm

/** Warns about a drained battery. */
const isDrained = ({ consumed }: Readings, settings: Settings) =>
  capacityLimit(settings) > 0 && consumed >= capacityLimit(settings)

const batteryAlert = (text: string, { battery }: Readings): Part =>
  battery === 'ok' ? { text } : { text, page: SEVERITY[battery], isBlinking: true }

/** osdPrintFloat, without the symbols around the number. */
function number(
  value: number,
  places: number,
  isRounded: boolean,
  toText: (whole: number) => string = String,
) {
  const scale = 10 ** places
  const scaled = fround(fround(value) * scale)
  const digits = abs(isRounded ? roundEven(scaled) : trunc(scaled))
  const sign = scaled < 0 && digits > 0 ? HYPHEN : ''
  const fraction = places > 0 ? `.${zeros(digits % scale, places)}` : ''

  return sign + toText(trunc(digits / scale)) + fraction
}

const toLength = (meters: number, units: Units) =>
  units === 'imperial' ? fround(meters * fround(FEET_PER_METER)) : meters

const lengthUnit = (units: Units) => symbol(units === 'imperial' ? 'FT' : 'M')

const toSpeed = (centimeters: number, units: Units) =>
  units === 'metric'
    ? trunc((centimeters * 36) / 1000)
    : trunc(trunc((centimeters * 10000) / 5080) / 88)

const speedUnit = (units: Units) => symbol(units === 'metric' ? 'KPH' : 'MPH')

const toTemperature = (celsius: number, units: Units) =>
  units === 'imperial' ? roundEven((celsius * 9) / 5 + 32) : celsius

const temperatureUnit = (units: Units) => symbol(units === 'imperial' ? 'F' : 'C')

function altitude(centimeters: number, places: number, units: Units) {
  const value = number(toLength(centimeters, units) / 100, places, true)

  return symbol('ALTITUDE') + value + lengthUnit(units)
}

function distance(meters: number, units: Units) {
  const isImperial = units === 'imperial'
  const value = toLength(meters, units)
  const limit = isImperial ? 5280 : 1000

  if (value < limit) {
    return number(value, 0, false) + lengthUnit(units)
  }

  const long = value / limit

  return number(long, long >= 10 ? 1 : 2, false) + symbol(isImperial ? 'MILES' : 'KM')
}

const DEGREE = 1e7

function decimalCoordinate(value: number, places: number) {
  const fraction = trunc((abs(value) % DEGREE) / 10 ** (7 - places))

  return `${value < 0 ? HYPHEN : ''}${trunc(abs(value) / DEGREE)}.${zeros(fraction, places)}`
}

function sexagesimalCoordinate(value: number, directions: string) {
  const minutes = (abs(value) % DEGREE) * 60
  const seconds = (minutes % DEGREE) * 60
  const tenths = trunc(((seconds % DEGREE) * 10) / DEGREE)

  return [
    trunc(abs(value) / DEGREE),
    symbol('STICK_OVERLAY_SPRITE_HIGH'),
    zeros(trunc(minutes / DEGREE), 2),
    symbol('GPS_MINUTE'),
    `${zeros(trunc(seconds / DEGREE), 2)}.${tenths}`,
    symbol('GPS_SECOND'),
    directions[value < 0 ? 1 : 0],
  ].join('')
}

const OLC_ALPHABET = '23456789CFGHJMPQRVWX'

/** The finest steps of the code per degree. */
const OLC_LATITUDE_STEPS = 2.5e7
const OLC_LONGITUDE_STEPS = 8.192e6

/** Open Location Code of 11 digits. */
function plusCode(latitude: number, longitude: number) {
  let north = trunc(90 * OLC_LATITUDE_STEPS + (latitude / DEGREE) * OLC_LATITUDE_STEPS)
  let east = trunc(180 * OLC_LONGITUDE_STEPS + (longitude / DEGREE) * OLC_LONGITUDE_STEPS)
  let text = ''

  for (let cellsPerDegree = 1 / 20; cellsPerDegree <= 8000; cellsPerDegree *= 20) {
    const height = OLC_LATITUDE_STEPS / cellsPerDegree
    const width = OLC_LONGITUDE_STEPS / cellsPerDegree

    text += OLC_ALPHABET[trunc(north / height)] + OLC_ALPHABET[trunc(east / width)]
    north %= height
    east %= width

    if (text.length === 8) {
      text += '+'
    }
  }

  return text + OLC_ALPHABET[trunc(north / 625) * 4 + trunc(east / 256)]
}

function coordinate(axis: 'LAT' | 'LON'): Draw {
  return (r, _, type) => {
    const value = axis === 'LAT' ? r.latitude : r.longitude
    const shown = r.hadFix ? value : 0
    const isBlinking = r.hadFix && !r.hasFix

    if (type === 4) {
      const code = r.hadFix ? plusCode(r.latitude, r.longitude) : '--------+---'

      return { text: symbol('SAT_L') + symbol('SAT_R') + code, isBlinking }
    }

    const text =
      type === 3
        ? sexagesimalCoordinate(shown, axis === 'LAT' ? 'NS' : 'EW')
        : decimalCoordinate(shown, type === 2 ? 4 : 7)

    return { text: symbol(axis) + text, isBlinking }
  }
}

const time = (seconds: number) =>
  `${zeros(trunc(seconds / 60), 2)}:${zeros(trunc(seconds) % 60, 2)}`

function preciseTime(seconds: number, precision: Timer['precision']) {
  if (precision === 'seconds') {
    return time(seconds)
  }

  const [parts, width] = precision === 'tenths' ? [10, 1] : [100, 2]

  return `${time(seconds)}.${zeros(trunc(roundEven(seconds * 1000) / (1000 / parts)) % parts, width)}`
}

/** The symbol and the value of a timer. */
function readTimer({ source }: Timer, readings: Readings): [string, number] {
  const { isArmed, onTime, flightTime, armedTime, launchTime } = readings

  switch (source) {
    case 'on':
      return [symbol('ON_M'), onTime]
    case 'armed-total':
      return [symbol('FLY_M'), flightTime]
    case 'armed-last':
      return [symbol('FLY_M'), armedTime]
    case 'on-or-armed':
      return isArmed ? [symbol('FLY_M'), flightTime] : [symbol('ON_M'), onTime]
    case 'launch':
      return ['L', launchTime]
  }
}

const isTimeOver = (timer: Timer, readings: Readings) =>
  timer.alarm > 0 && readTimer(timer, readings)[1] >= timer.alarm * 60

function timer(index: 0 | 1): Draw {
  return (readings, { timers }) => {
    const shown = timers[index]
    const [icon, seconds] = readTimer(shown, readings)
    const isAnyOver = timers.some((other) => isTimeOver(other, readings))

    return {
      text: icon + preciseTime(seconds, shown.precision),
      page: isAnyOver ? SEVERITY.critical : SEVERITY.normal,
      isBlinking: isTimeOver(shown, readings),
    }
  }
}

function lapTime(icon: string, lap: keyof Readings['lapTimes']): Draw {
  return ({ lapTimes }) => {
    const milliseconds = lapTimes[lap] + 5
    const seconds = spaces(trunc(milliseconds / 1000), 3)

    return `${symbol(icon)}${seconds}.${zeros(trunc((milliseconds % 1000) / 10), 2)}`
  }
}

function batterySymbol({ battery, cellVoltage }: Readings, settings: Settings) {
  if (battery === 'critical') {
    return symbol('MAIN_BATT')
  }

  const { minCellVoltage, maxCellVoltage } = settings
  const step = trunc((8 * (cellVoltage - minCellVoltage)) / (maxCellVoltage - minCellVoltage))

  return symbol('BATT_EMPTY', -clamp(step, 0, 6))
}

const BAR_CELLS = 11

function batteryPercentage({ consumed, cellVoltage }: Readings, settings: Settings) {
  const { batteryCapacity, minCellVoltage, maxCellVoltage } = settings

  const percentage =
    batteryCapacity > 0
      ? ((batteryCapacity - consumed) * 100) / batteryCapacity
      : ((cellVoltage - minCellVoltage) * 100) / (maxCellVoltage - minCellVoltage)

  return clamp(trunc(percentage), 0, 100)
}

function batteryBar(halves: number) {
  const full = trunc(halves / 2)

  const cells: string[] = Array.from({ length: BAR_CELLS }, (_, i) =>
    i < full ? 'PB_FULL' : 'PB_EMPTY',
  )

  if (halves % 2 === 1) {
    cells[full] = 'PB_HALF'
  } else if (full > 0 && full < BAR_CELLS) {
    cells[full] = 'PB_END'
  }

  return ['PB_START', ...cells, 'PB_CLOSE'].map((name) => symbol(name)).join('')
}

function batteryUsage(readings: Readings, settings: Settings, type: number): Part {
  const { batteryCapacity } = settings
  const { consumed } = readings
  const isUsed = type === 2 || type === 4

  const wrap = (text: string) =>
    capacityLimit(settings) > 0
      ? critical(text, isDrained(readings, settings))
      : batteryAlert(text, readings)

  if (type === 3 || type === 4) {
    const left = clamp(batteryCapacity - consumed, 0, batteryCapacity)

    const percentage =
      batteryCapacity > 0
        ? clamp(roundEven((100 * (isUsed ? consumed : left)) / batteryCapacity), 0, 100)
        : batteryPercentage(readings, settings)

    const shown = batteryCapacity === 0 && isUsed ? 100 - percentage : percentage

    return wrap(`${symbol('MAH')}${shown}%`)
  }

  const percentage = batteryPercentage(readings, settings)
  const used = clamp(consumed, 0, batteryCapacity)

  const part =
    batteryCapacity > 0
      ? (isUsed ? used : batteryCapacity - used) / batteryCapacity
      : (isUsed ? 100 - percentage : percentage) / 100

  return wrap(batteryBar(Math.min(BAR_CELLS * 2, Math.ceil(part * BAR_CELLS * 2))))
}

const sector = (degrees: number) => trunc(((degrees + 360) * 16 + 180) / 360) % 16

const arrow = (degrees: number) => symbol('ARROW_SOUTH', (24 - sector(degrees)) % 16)

const COMPASS = ['W', 'N', 'E', 'S', 'W', 'N']
  .flatMap((direction) => [direction, 'LINE', 'DIVIDED_LINE', 'LINE'])
  .map((name) => symbol(`HEADING_${name}`))
  .join('')

const BAR_STEPS = 9

function horizon({ roll, pitch }: Readings, settings: Settings): Part[] {
  const sign = settings.isHorizonInverted ? -1 : 1
  const maxPitch = settings.maxHorizonPitch * 10
  const maxRoll = settings.maxHorizonRoll * 10
  const shownRoll = clamp(roll * sign, -maxRoll, maxRoll)
  const shownPitch = clamp(pitch * sign, -maxPitch, maxPitch)
  const offset = (maxPitch > 0 ? trunc((shownPitch * 25) / maxPitch) : shownPitch) - 41
  const parts: Part[] = []

  for (let x = -4; x <= 4; x++) {
    const y = trunc((-shownRoll * x) / 64) - offset

    if (y >= 0 && y <= 81) {
      parts.push({ x, y: trunc(y / BAR_STEPS), text: symbol('AH_BAR9_0', y % BAR_STEPS) })
    }
  }

  return parts
}

const SIDEBAR_X = 7

const sidebars = (): Part[] => [
  ...[-3, -2, -1, 0, 1, 2, 3].flatMap((y) => [
    { x: -SIDEBAR_X, y, text: symbol('AH_DECORATION') },
    { x: SIDEBAR_X, y, text: symbol('AH_DECORATION') },
  ]),
  { x: 1 - SIDEBAR_X, text: symbol('AH_LEFT') },
  { x: SIDEBAR_X - 1, text: symbol('AH_RIGHT') },
]

const SIN_25_DEGREES = 0.422618261740699

function upDownReference({ roll, pitch }: Readings): Drawing {
  const radians = Math.PI / 1800
  const forward = -Math.sin(pitch * radians)
  const sideways = -Math.sin(roll * radians) * Math.cos(pitch * radians)
  const down = -Math.cos(roll * radians) * Math.cos(pitch * radians)

  if (abs(down) >= SIN_25_DEGREES || abs(sideways) >= SIN_25_DEGREES) {
    return ''
  }

  const sign = forward < 0 ? -1 : 1
  const toCells = (value: number, cells: number) => roundEven((value * cells * 4) / Math.PI)

  return {
    x: toCells(sign * sideways, 14),
    y: toCells(sign * down, 8),
    text: pitch > 0 ? 'D' : 'U',
  }
}

const STICK_COLUMNS = 7
const STICK_ROWS = 5
const SPRITE_STEPS = 3
const STICK_STEPS = STICK_ROWS * SPRITE_STEPS

const CHANNELS = {
  1: { left: ['pitch', 'yaw'], right: ['throttle', 'roll'] },
  2: { left: ['throttle', 'yaw'], right: ['pitch', 'roll'] },
  3: { left: ['pitch', 'roll'], right: ['throttle', 'yaw'] },
  4: { left: ['throttle', 'roll'], right: ['pitch', 'yaw'] },
} as const

function sticks(side: 'left' | 'right'): Draw {
  return (readings, { radioMode }) => {
    const [vertical, horizontal] = CHANNELS[radioMode][side]

    const position = (channel: keyof Readings['sticks'], steps: number) =>
      Math.min(steps - 1, trunc(((clamp(readings.sticks[channel], -1, 1) + 1) / 2) * steps))

    const line = symbol('STICK_OVERLAY_HORIZONTAL').repeat(3)
    const y = STICK_STEPS - 1 - position(vertical, STICK_STEPS)

    return [
      ...[0, 1, 3, 4].map((row) => ({ x: 3, y: row, text: symbol('STICK_OVERLAY_VERTICAL') })),
      { y: 2, text: line + symbol('STICK_OVERLAY_CENTER') + line },
      {
        x: position(horizontal, STICK_COLUMNS),
        y: trunc(y / SPRITE_STEPS),
        text: symbol('STICK_OVERLAY_SPRITE_HIGH', y % SPRITE_STEPS),
      },
    ]
  }
}

function cameraFrame(_: Readings, { cameraFrame: { width, height } }: Settings): Part[] {
  const corner = symbol('STICK_OVERLAY_CENTER')
  const edge = corner + symbol('STICK_OVERLAY_HORIZONTAL').repeat(width - 2) + corner
  const side = symbol('STICK_OVERLAY_VERTICAL')

  // The original also draws the sides over the row below the frame's last one and then covers them.
  return [
    { text: edge },
    ...Array.from({ length: height - 1 }, (_, i) => [
      { y: i + 1, text: side },
      { x: width - 1, y: i + 1, text: side },
    ]).flat(),
    { y: height - 1, text: edge },
  ]
}

function flipArrow({ roll, pitch, isUpsideDownOnGround }: Readings): Drawing {
  if (!isUpsideDownOnGround) {
    return ''
  }

  const fullRoll = trunc(roll / 10)
  const shownPitch = trunc(pitch / 10)
  const shownRoll = abs(fullRoll) > 90 ? (fullRoll < 0 ? -180 : 180) - fullRoll : fullRoll

  if (shownRoll === 0 && shownPitch === 0) {
    return ''
  }

  const arrowOf = (name: string, offset = 0): Part => ({
    text: symbol(`ARROW_${name}`, offset),
    page: SEVERITY.info,
  })

  const isRight = shownRoll > 0
  const isDown = shownPitch > 0

  if (abs(shownPitch) < 2 * abs(shownRoll) && abs(shownRoll) < 2 * abs(shownPitch)) {
    return isRight ? arrowOf('WEST', isDown ? 2 : -2) : arrowOf('EAST', isDown ? -2 : 2)
  }

  if (abs(shownPitch) > abs(shownRoll)) {
    return arrowOf(isDown ? 'SOUTH' : 'NORTH')
  }

  return arrowOf(isRight ? 'WEST' : 'EAST')
}

function warning({ warning: shown }: Readings): Drawing {
  if (!shown) {
    return ''
  }

  return {
    text: shown.text,
    page: SEVERITY[shown.severity],
    isBlinking: shown.severity === 'warning' || shown.severity === 'critical',
  }
}

function wattHours(readings: Readings, settings: Settings): Part {
  const { wattHours: used } = readings
  const hundredths = trunc(fround(fround(fround(used) - trunc(used)) * 100))

  const text =
    used < 1
      ? `${spaces(roundEven(used * 1000), 3)}MWH`
      : `${spaces(trunc(used), 3)}.${zeros(hundredths, 2)}WH`

  return { text, page: isDrained(readings, settings) ? SEVERITY.critical : SEVERITY.normal }
}

/** Betaflight counts it in microseconds, and more do not fit into an integer. */
const MAX_REMAINING_SECONDS = 0x7fffffff / 1e6

function remainingTime({ consumed, flightTime }: Readings, settings: Settings): Drawing {
  const limit = capacityLimit(settings)

  if (limit === 0 || consumed <= 0.1 * limit) {
    return '--:--'
  }

  if (consumed >= limit) {
    return critical('00:00', true)
  }

  return time(Math.min(MAX_REMAINING_SECONDS, ((limit - consumed) * flightTime) / consumed))
}

function efficiency({ hasFix, isArmed, groundSpeed, current }: Readings, { units }: Settings) {
  const speed = toSpeed(groundSpeed, units)
  const isKnown = hasFix && isArmed && groundSpeed >= 100
  const value = isKnown ? roundEven((current * 10) / speed) : 0
  const text = value > 0 && value <= 9999 ? spaces(value, 4) : '----'

  return `${text}${symbol('MAH')}/${symbol(units === 'imperial' ? 'MILES' : 'KM')}`
}

function satellites(r: Readings, settings: Settings): Part {
  const pdop = settings.hasPdop ? ` ${number(r.pdop / 100, 1, true)}` : ''
  const text = `${symbol('SAT_L')}${symbol('SAT_R')}${spaces(r.satellites, 2)}${pdop}`

  return critical(text, !r.hasFix || r.satellites < 4)
}

function vtx({ vtx: { band, channel, power } }: Readings, _: Settings, type: number) {
  return type === 2 ? power : `${band}:${channel}:${power}`
}

function current({ current: value }: Readings) {
  const toText = (whole: number) => {
    if (value >= 0) {
      return spaces(whole, 3)
    }

    return value > -1000 ? ` -${whole}` : `-${spaces(whole, 2)}`
  }

  return number(abs(value) / 100, 2, false, toText) + symbol('AMP')
}

function angle(icon: string, decidegrees: number) {
  const toText = (whole: number) => (decidegrees < 0 ? '-' : ' ') + zeros(whole, 2)

  return symbol(icon) + number(abs(decidegrees / 10), 1, true, toText)
}

function verticalSpeed({ hasAltitude, verticalSpeed: speed }: Readings, { units }: Settings) {
  if (!hasAltitude) {
    return HYPHEN
  }

  const value = toLength(speed, units) / 100
  const icon = symbol(value < 0 ? 'ARROW_SMALL_DOWN' : 'ARROW_SMALL_UP')

  return icon + number(abs(value), 1, true) + symbol(units === 'imperial' ? 'FTPS' : 'MPS')
}

function dateTime({ date }: Readings, _: Settings, type: number) {
  const month = zeros(date.getMonth() + 1, 2)
  const day = zeros(date.getDate(), 2)
  const minutes = `${zeros(date.getHours(), 2)}:${zeros(date.getMinutes(), 2)}`
  const seconds = `${minutes}:${zeros(date.getSeconds(), 2)}`

  if (type === 3) {
    return seconds
  }

  return type === 2
    ? `${month}.${day} ${minutes}`
    : `${date.getFullYear()}-${month}-${day} ${seconds}`
}

const pids =
  (axis: string, values: number[]): Draw =>
  () =>
    [axis, ...values.map((value) => spaces(value, 3))].join(' ')

const debug =
  (name: string): Draw =>
  () =>
    `${name} ${Array(4).fill(spaces(0, 5)).join(' ')}`

const perMotor = (values: number[]): Part[] =>
  values.map((value, y) => ({ y, text: String(Math.min(99999, value)) }))

const STOPPED_MOTOR_SPEED = 1000

const waypoint =
  (
    draw: (waypoint: NonNullable<Readings['waypoint']>, ...rest: Parameters<Draw>) => Drawing,
  ): Draw =>
  (readings, settings, type) =>
    readings.waypoint ? draw(readings.waypoint, readings, settings, type) : HYPHEN

function channels({ sticks }: Readings, { shownChannels }: Settings): Part[] {
  const { roll, pitch, yaw, throttle } = sticks
  const values = [roll, pitch, yaw, throttle]

  return shownChannels.flatMap((channel, y) =>
    channel < 0 ? [] : [{ y, text: spaces(trunc(fround(fround(values[channel] ?? 0) * 1000)), 5) }],
  )
}

const navMap = ({ map, hasFix, hasHome, yaw }: Readings, { units }: Settings) =>
  drawNavMap({
    map,
    hasFix,
    hasHome,
    arrow: arrow(trunc(yaw / 10)),
    toUnits: (meters) => toLength(meters, units),
    unit: lengthUnit(units),
  })

const ELEMENTS: Partial<Record<ElementId, Draw>> = {
  RSSI_VALUE: ({ rssi }, { rssiAlarm }) =>
    critical(symbol('RSSI') + spaces(Math.min(99, rssi), 2), rssi < rssiAlarm),
  MAIN_BATT_VOLTAGE: (r, settings) => {
    const value = number(r.voltage / 100, r.voltage >= 1000 ? 1 : 2, true)

    return batteryAlert(batterySymbol(r, settings) + value + symbol('VOLT'), r)
  },
  CROSSHAIRS: () => symbol('AH_CENTER_LINE') + symbol('AH_CENTER') + symbol('AH_CENTER_LINE_RIGHT'),
  ARTIFICIAL_HORIZON: horizon,
  HORIZON_SIDEBARS: sidebars,
  ITEM_TIMER_1: timer(0),
  ITEM_TIMER_2: timer(1),
  FLYMODE: ({ mode }) => mode,
  CRAFT_NAME: ({ craftName }) => craftName.toUpperCase() || 'CRAFT_NAME',
  THROTTLE_POS: ({ throttle }) => symbol('THR') + spaces(throttle, 3),
  VTX_CHANNEL: vtx,
  CURRENT_DRAW: current,
  MAH_DRAWN: (r, settings) =>
    critical(spaces(r.consumed, 4) + symbol('MAH'), isDrained(r, settings)),
  GPS_SPEED: ({ hasFix, groundSpeed }, { units }) => {
    const value = hasFix ? spaces(toSpeed(groundSpeed, units), 3) : HYPHEN

    return symbol('SPEED') + value + speedUnit(units)
  },
  GPS_SATS: satellites,
  ALTITUDE: (r, { units, altitudeAlarm }, type) => {
    const value = type > 2 ? r.altitudeAboveSea : r.altitude
    const text = r.hasAltitude ? altitude(value, type % 2, units) : symbol('ALTITUDE') + HYPHEN
    const isHigh = trunc(toLength(r.altitude, units) / 100) >= altitudeAlarm

    return critical(text, r.isArmed && isHigh)
  },
  ROLL_PIDS: pids('ROL', [45, 80, 30, 40, 120]),
  PITCH_PIDS: pids('PIT', [47, 84, 34, 46, 125]),
  YAW_PIDS: pids('YAW', [45, 80, 0, 0, 120]),
  POWER: ({ current: amperage, voltage }) => `${spaces(trunc((amperage * voltage) / 10000), 4)}W`,
  PIDRATE_PROFILE: () => '1-1',
  WARNINGS: warning,
  AVG_CELL_VOLTAGE: (r, settings) =>
    batteryAlert(
      batterySymbol(r, settings) + number(r.cellVoltage / 100, 2, false) + symbol('VOLT'),
      r,
    ),
  GPS_LON: coordinate('LON'),
  GPS_LAT: coordinate('LAT'),
  DEBUG: debug('DBG'),
  DEBUG2: debug('D2 '),
  PITCH_ANGLE: ({ pitch }) => angle('PITCH', pitch),
  ROLL_ANGLE: ({ roll }) => angle('ROLL', roll),
  MAIN_BATT_USAGE: batteryUsage,
  DISARMED: ({ isArmed }) => (isArmed ? '' : 'DISARMED'),
  HOME_DIR: ({ hasFix, hasHome, homeDistance, homeDirection, yaw }) => {
    if (!hasFix || !hasHome) {
      return HYPHEN
    }

    return homeDistance > 0 ? arrow(trunc((homeDirection - yaw) / 10)) : symbol('OVER_HOME')
  },
  HOME_DIST: ({ isArmed, hasFix, hasHome, homeDistance }, { units, distanceAlarm }) => ({
    text: symbol('HOMEFLAG') + (hasFix && hasHome ? distance(homeDistance, units) : HYPHEN),
    isBlinking: isArmed && hasFix && hasHome && distanceAlarm > 0 && homeDistance >= distanceAlarm,
  }),
  NUMERICAL_HEADING: ({ yaw }) => arrow(trunc(yaw / 10)) + zeros(trunc(yaw / 10), 3),
  NUMERICAL_VARIO: verticalSpeed,
  COMPASS_BAR: ({ yaw }) => {
    const start = sector(trunc(yaw / 10))

    return COMPASS.slice(start, start + 9)
  },
  ESC_TMP: ({ escTemperature }, { units, escTemperatureAlarm: alarm }) => ({
    text: `E${symbol('TEMPERATURE')}${spaces(toTemperature(escTemperature, units), 3)}${temperatureUnit(units)}`,
    isBlinking: alarm > 0 && escTemperature >= alarm,
  }),
  ESC_RPM: ({ motorSpeeds }) => perMotor(motorSpeeds),
  ESC_RPM_FREQ: ({ motorSpeeds }) => perMotor(motorSpeeds.map((speed) => trunc(speed / 60))),
  REMAINING_TIME_ESTIMATE: remainingTime,
  RTC_DATETIME: dateTime,
  ADJUSTMENT_RANGE: ({ adjustment }) =>
    adjustment ? `${adjustment.name}: ${spaces(adjustment.value, 3)}` : '',
  CORE_TEMPERATURE: ({ coreTemperature }, { units }) =>
    `C${symbol('TEMPERATURE')}${spaces(toTemperature(coreTemperature, units), 3)}${temperatureUnit(units)}`,
  ANTI_GRAVITY: ({ isAntiGravityActive }) => (isAntiGravityActive ? 'AG' : ''),
  G_FORCE: ({ gForce }) => `${number(gForce, 1, true)}G`,
  MOTOR_DIAG: ({ motors, motorSpeeds }) =>
    motors
      .map((motor, i) =>
        motorSpeeds[i] < STOPPED_MOTOR_SPEED
          ? 'S'
          : symbol('AH_BAR9_8', -trunc(clamp(motor, 0, 1) * 8)),
      )
      .join(''),
  LOG_STATUS: ({ logNumber }) => (logNumber === null ? '' : symbol('BBLOG') + logNumber),
  FLIP_ARROW: flipArrow,
  LINK_QUALITY: ({ linkQuality, radioMode }, { linkQualityAlarm }, type) => {
    const mode = type === 2 ? '' : `${radioMode}:`

    return critical(
      symbol('LINK_QUALITY') + mode + spaces(linkQuality, 2),
      linkQuality < linkQualityAlarm,
    )
  },
  FLIGHT_DIST: ({ hasFix, hasHome, flownDistance }, { units }) =>
    symbol('TOTAL_DISTANCE') +
    (hasFix && hasHome ? distance(trunc(flownDistance / 100), units) : HYPHEN),
  STICK_OVERLAY_LEFT: sticks('left'),
  STICK_OVERLAY_RIGHT: sticks('right'),
  PILOT_NAME: ({ pilotName }) => pilotName.toUpperCase() || 'PILOT_NAME',
  RATE_PROFILE_NAME: (_, { profileNames }) => profileNames.rate.toUpperCase() || 'RATE_1',
  PID_PROFILE_NAME: (_, { profileNames }) => profileNames.pid.toUpperCase() || 'PID_1',
  PROFILE_NAME: (_, { profile, profileNames }) =>
    profileNames.osd.toUpperCase() || `OSD_${profile}`,
  BATTERY_PROFILE_NAME: (_, { profileNames }) => profileNames.battery.toUpperCase() || 'BAT1',
  RC_CHANNELS: channels,
  RSSI_DBM_VALUE: ({ rssiDbm, antenna }, { rssiDbmAlarm }) =>
    critical(
      `${symbol('RSSI')}${spaces(rssiDbm, 3)}${antenna === null ? '' : `:${antenna + 1}`}`,
      rssiDbm < rssiDbmAlarm,
    ),
  CAMERA_FRAME: cameraFrame,
  EFFICIENCY: efficiency,
  TOTAL_FLIGHTS: ({ flightCount }) => `#${flightCount}`,
  UP_DOWN_REFERENCE: upDownReference,
  TX_UPLINK_POWER: ({ radioPower }) =>
    symbol('RSSI') +
    (radioPower < 1000 ? `${spaces(radioPower, 3)}MW` : `${number(radioPower / 1000, 1, false)}W`),
  WATT_HOURS_DRAWN: wattHours,
  AUX_VALUE: ({ auxiliary }, { auxiliarySymbol }) =>
    String.fromCharCode(auxiliarySymbol) + auxiliary,
  NAV_MAP: navMap,
  READY_MODE: ({ isReady, isArmed }) => (isReady && !isArmed ? 'READY' : ''),
  RSNR_VALUE: ({ signalToNoise }) => symbol('RSSI') + spaces(signalToNoise, 3),
  GPS_LAP_TIME_CURRENT: lapTime('TOTAL_DISTANCE', 'current'),
  GPS_LAP_TIME_PREVIOUS: lapTime('PREV_LAP_TIME', 'previous'),
  GPS_LAP_TIME_BEST3: lapTime('CHECKERED_FLAG', 'bestThree'),
  CUSTOM_MSG0: () => 'CUSTOM_MSG1',
  CUSTOM_MSG1: () => 'CUSTOM_MSG2',
  CUSTOM_MSG2: () => 'CUSTOM_MSG3',
  CUSTOM_MSG3: () => 'CUSTOM_MSG4',
  LIDAR_DIST: ({ lidarDistance }) => `RF:${lidarDistance > 0 ? spaces(lidarDistance, 3) : '---'}`,
  CUSTOM_SERIAL_TEXT: () => '---',
  WP_NUMBER: waypoint(({ number: current, count }) => `WP${current}/${count}`),
  WP_CURRENT_LAT: waypoint(({ latitude }) => symbol('LAT') + decimalCoordinate(latitude, 7)),
  WP_CURRENT_LON: waypoint(({ longitude }) => symbol('LON') + decimalCoordinate(longitude, 7)),
  WP_CURRENT_ALT: waypoint((shown, readings, { units }, type) =>
    altitude(type > 2 ? readings.altitudeAboveSea : shown.altitude, type % 2, units),
  ),
  WP_DISTANCE: waypoint((shown, _, { units }) => distance(shown.distance, units)),
  WP_DIRECTION: waypoint(({ direction }, { yaw }) => arrow(trunc((direction - yaw) / 10))),
  WP_NEXT_NUMBER: waypoint(({ number: current, count }) =>
    current < count ? `NEXT${current + 1}` : HYPHEN,
  ),
  WP_ETA: waypoint(({ seconds }) => (seconds > 0 ? time(seconds) : HYPHEN)),
  POS_HOLD_READY: ({ isPositionHoldReady }) => (isPositionHoldReady ? 'POSH RDY' : ''),
  AIRSPEED: ({ hasAirspeed, airspeed }, { units }) => {
    const value = hasAirspeed ? spaces(toSpeed(airspeed, units), 3) : HYPHEN

    return `${symbol('SPEED')}a${value}${speedUnit(units)}`
  },
}

export function drawOsd(
  { elements, settings }: Layout<ElementId, Settings>,
  readings: Readings,
  isBlinkHidden: boolean,
): DrawnElement<ElementId>[] {
  const placements = new Map(elements.map((element) => [element.id, element]))

  return DRAWING_ORDER.flatMap((id) => {
    const placement = placements.get(id)
    const drawing = placement && ELEMENTS[id]?.(readings, settings, placement.type ?? 1)

    return drawing ? [{ id, writes: toWrites(placement, drawing, isBlinkHidden) }] : []
  })
}
