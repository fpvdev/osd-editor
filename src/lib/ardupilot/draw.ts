/*
 * Draws the OSD screens exactly as ArduPilot does.
 * Ported from AP_OSD_Screen.cpp, AP_OSD_Backend.cpp, AP_OSD_MSP_DisplayPort.cpp, AP_OSD_MAX7456.cpp
 * and AP_OLC.cpp of ArduPilot (https://github.com/ArduPilot/ardupilot), licensed under GPL-3.0-or-later.
 * `npm run update-osd-reference` compares the result with the original code.
 */
import type { DrawnElement, VideoSystem, Write } from '../osd/display'
import type { SpeedUnit } from '../osd/speedUnits'

import firmware from './firmware.json'
import { format } from './format'
import { elementOf, param, type Params } from './params'
import { GPS_STATUS, type Sensors } from './sensors'

type SymbolName = keyof typeof firmware.symbols.ardupilot
type Unit = 'altitude' | 'speed' | 'climb' | 'distance' | 'longDistance' | 'temperature'

/** Values that ArduPilot carries over from frame to frame. */
export interface Memory {
  averageCurrent: number
  maxBatteryVoltage: number
  shownFlap: number
}

const f = Math.fround
const { trunc, floor, abs } = Math

const TWO_PI = f(Math.PI * 2)
const DEGREES = 180 / Math.PI
const CENTIDEGREES = 18000 / Math.PI

const OPTION = {
  decimalPack: 1 << 0,
  invertedWind: 1 << 1,
  invertedRoll: 1 << 2,
  imperialMiles: 1 << 3,
  noCrosshair: 1 << 4,
  betaflightArrows: 1 << 5,
  aviationHorizon: 1 << 6,
  radioMode: 1 << 7,
}

const MSP_OPTION = { betaflightSymbols: 1 << 2, inavSymbols: 1 << 3 }

const TILE_RATIO = f(12 / 18)
const ANALOG_TILE_RATIO = { pal: f(12 / 15), ntsc: f(12 / f(18.46)) }
const HORIZON_REACH = 4
const MAX_PITCH = f((Math.PI / 180) * 20)
const ROWS_PER_RADIAN = f(16 / ((Math.PI / 180) * 80))

const MAX_TEXT = 32
const MAX_SENT = 30
const MAX_SENT_INAV = 29
const TRAILING_DOT_OFFSET = 0x90
const LEADING_DOT_OFFSET = 0xa0

/** Longer messages are scrolled. */
export const MESSAGE_WIDTH = 26
const MESSAGE_STEP_MS = 200
const MESSAGE_PAUSE = 5

const IMPERIAL = 1
const AVIATION = 3

const UNITS: Record<Unit, [icon: SymbolName, scale: number, offset?: number]>[] = [
  {
    altitude: ['ALT_M', 1],
    speed: ['KMH', 3.6],
    climb: ['MS', 1],
    distance: ['M', 1],
    longDistance: ['KM', 1 / 1000],
    temperature: ['DEGREES_C', 1],
  },
  {
    altitude: ['ALT_FT', 3.28084],
    speed: ['MPH', 2.23694],
    climb: ['FS', 3.28084],
    distance: ['FT', 3.28084],
    longDistance: ['MI', 1 / 1609.34],
    temperature: ['DEGREES_F', 1.8, 32],
  },
  {
    altitude: ['ALT_M', 1],
    speed: ['MS', 1],
    climb: ['MS', 1],
    distance: ['M', 1],
    longDistance: ['KM', 1 / 1000],
    temperature: ['DEGREES_C', 1],
  },
  {
    altitude: ['ALT_FT', 3.28084],
    speed: ['KN', 1.94384],
    climb: ['FTMIN', 196.85],
    distance: ['FT', 3.28084],
    longDistance: ['NM', 0.000539957],
    temperature: ['DEGREES_C', 1],
  },
]

const COMPASS = (['N', 'E', 'S', 'W'] as const).flatMap((direction): SymbolName[] => [
  `HEADING_${direction}`,
  'HEADING_LINE',
  'HEADING_DIVIDED_LINE',
  'HEADING_LINE',
])

const LADDER = [...'ABCDEFGEFGEFGEFHIJ'].map((sector) => `SIDEBAR_${sector}` as SymbolName)

const roundAway = (value: number) => Math.sign(value) * floor(abs(value) + 0.5)

function wrapTurn(radians: number) {
  const rest = f(radians % TWO_PI)

  return rest < 0 ? f(rest + TWO_PI) : rest
}

const length = (...parts: number[]) =>
  f(Math.sqrt(parts.reduce((sum, part) => f(sum + f(f(part) * f(part))), 0)))

const toCentidegrees = (radians: number) => f(f(radians) * CENTIDEGREES)
const toDegrees = (radians: number) => f(f(radians) * DEGREES)

const OLC_ALPHABET = '23456789CFGHJMPQRVWX'
const LATITUDE_LIMIT = 900000000
const LONGITUDE_LIMIT = 1800000000

/** Open Location Code of a position in 1e-7 degrees. */
function plusCode(latitude: number, longitude: number) {
  let lat = Math.max(-LATITUDE_LIMIT, latitude)

  if (lat >= LATITUDE_LIMIT) {
    lat = LATITUDE_LIMIT - 625
  }

  lat += LATITUDE_LIMIT
  let lon =
    (((longitude + LONGITUDE_LIMIT) % (2 * LONGITUDE_LIMIT)) + 2 * LONGITUDE_LIMIT) %
    (2 * LONGITUDE_LIMIT)

  let text = ''

  for (let resolution = 200000000; resolution >= 1250; resolution /= 20) {
    text += OLC_ALPHABET[floor(lat / resolution)] + OLC_ALPHABET[floor(lon / resolution)]
    lat %= resolution
    lon %= resolution

    if (text.length === 8) {
      text += '+'
    }
  }

  return text
}

/** Merges the first decimal point into the digits around it. */
function packDecimals(text: string) {
  const dot = text.indexOf('.', 1)
  const isDigit = (character = '') => character >= '0' && character <= '9'

  if (dot < 0 || !isDigit(text[dot - 1]) || !isDigit(text[dot + 1])) {
    return text
  }

  const shift = (position: number, offset: number) =>
    String.fromCharCode(text.charCodeAt(position) + offset)

  return (
    text.slice(0, dot - 1) +
    shift(dot - 1, TRAILING_DOT_OFFSET) +
    shift(dot + 1, LEADING_DOT_OFFSET) +
    text.slice(dot + 2)
  )
}

const untilZero = (text: string) => text.split('\0', 1)[0]

const unitsOf = (params: Params) => Math.min(3, Math.max(0, param(params, 'OSD_UNITS')))

/** By the number of the units. */
const SPEED_UNITS: SpeedUnit[] = ['km/h', 'mph', 'm/s', 'kt']

export const speedUnit = (params: Params) => SPEED_UNITS[unitsOf(params)]

export const isInFeet = (params: Params) => [IMPERIAL, AVIATION].includes(unitsOf(params))

class Frame {
  readonly writes: Write[] = []
  readonly s: Sensors
  readonly memory: Memory
  readonly units: number
  /** The original draws some texts in letters when the font is from Betaflight. */
  readonly hasBetaflightLetters: boolean
  /** Width of a character to its height. */
  readonly tileRatio: number
  readonly params: Params
  private readonly isBlinkHidden: boolean
  private readonly symbols: Record<SymbolName, number>
  private readonly isInav: boolean
  private readonly isPacked: boolean
  private readonly maxSent: number

  constructor(
    params: Params,
    sensors: Sensors,
    memory: Memory,
    isBlinkHidden: boolean,
    video?: VideoSystem,
  ) {
    this.params = params
    this.s = sensors
    this.memory = memory
    this.isBlinkHidden = isBlinkHidden
    this.units = unitsOf(params)

    const options = param(params, 'MSP_OPTIONS')
    const isBetaflight = (options & MSP_OPTION.betaflightSymbols) !== 0
    const isInav = (options & MSP_OPTION.inavSymbols) !== 0

    // An analog OSD keeps the symbols of ArduPilot, but still takes the letters.
    this.hasBetaflightLetters = isBetaflight && !isInav
    this.symbols =
      firmware.symbols[this.hasBetaflightLetters && !video ? 'betaflight' : 'ardupilot']
    this.isInav = isInav && !video
    this.isPacked = this.hasOption('decimalPack') && !(isBetaflight && !video)
    this.tileRatio = video ? ANALOG_TILE_RATIO[video] : TILE_RATIO
    this.maxSent = video ? MAX_TEXT : MAX_SENT
  }

  setting(name: string) {
    return param(this.params, `OSD_${name}`)
  }

  hasOption(name: keyof typeof OPTION) {
    return (this.setting('OPTIONS') & OPTION[name]) !== 0
  }

  symbol(name: SymbolName) {
    return this.symbols[name]
  }

  icon(unit: Unit) {
    return this.symbols[UNITS[this.units][unit][0]]
  }

  scale(unit: Unit, value: number) {
    const [, scale, offset = 0] = UNITS[this.units][unit]

    return f(f(f(value) * f(scale)) + offset)
  }

  write(x: number, y: number, isBlinking: boolean, pattern: string, ...args: (number | string)[]) {
    if (isBlinking && this.isBlinkHidden) {
      return
    }

    const text = format(pattern, args).slice(0, MAX_TEXT)

    this.send(x, y, untilZero(this.isPacked ? packDecimals(text) : text))
  }

  send(x: number, y: number, text: string) {
    const column = x & 0xff
    const row = y & 0xff

    if (this.isInav) {
      this.sendInav(column, row, text.slice(0, MAX_SENT_INAV))
    } else if (text) {
      this.writes.push({ x: column, y: row, page: 0, text: text.slice(0, this.maxSent) })
    }
  }

  private sendInav(x: number, y: number, text: string) {
    const glyphs = [...text].map((character) => {
      const index = character.charCodeAt(0) * 2

      return { code: firmware.symbols.inav[index], page: firmware.symbols.inav[index + 1] }
    })

    for (let start = 0; start < glyphs.length;) {
      const { page } = glyphs[start]
      let end = start

      while (end < glyphs.length && glyphs[end].page === page) {
        end++
      }

      const codes = glyphs.slice(start, end).map(({ code }) => code)
      const run = untilZero(String.fromCharCode(...codes))

      if (run) {
        this.writes.push({ x: (x + start) & 0xff, y, page, text: run })
      }

      start = end
    }
  }

  arrow(centidegrees: number) {
    const count = this.symbol('ARROW_COUNT')
    const interval = trunc(36000 / count)
    let angle = trunc(centidegrees) % 36000

    if (angle < 0) {
      angle += 36000
    }

    if (this.hasOption('betaflightArrows')) {
      angle = angle > 18000 ? 54000 - angle : 18000 - angle
    }

    return this.symbol('ARROW_START') + (floor((angle + trunc(interval / 2)) / interval) % count)
  }

  speed(x: number, y: number, angle: number, metersPerSecond: number) {
    const arrow = this.arrow(toCentidegrees(angle))
    const speed = this.scale('speed', metersPerSecond)

    if (speed < 9.95) {
      this.write(x, y, false, '%c %1.1f%c', arrow, speed, this.icon('speed'))
    } else {
      this.write(x, y, false, '%c%3d%c', arrow, roundAway(speed), this.icon('speed'))
    }
  }

  altitude(x: number, y: number, pattern: string, meters: number, isBlinking = false) {
    if (!Number.isNaN(meters)) {
      const altitude = trunc(this.scale('altitude', meters))

      this.write(x, y, isBlinking, pattern, altitude, this.icon('altitude'), this.symbol('TERALT'))
    }
  }

  distance(x: number, y: number, meters: number) {
    let icon = this.icon('distance')
    let distance = this.scale('distance', meters)
    let pattern = '%4.0f%c'
    const isInMiles = this.units === IMPERIAL && distance > 5280 && this.hasOption('imperialMiles')

    if (distance > 9999 || isInMiles) {
      distance = this.scale('longDistance', meters)
      icon = this.icon('longDistance')

      if (distance < 9) {
        pattern = '%1.3f%c'
      } else if (distance < 99) {
        pattern = '%2.2f%c'
      } else if (distance < 999) {
        pattern = '%3.1f%c'
      }
    } else if (distance < 10) {
      pattern = '% 3.1f%c'
    }

    this.write(x, y, false, pattern, distance, icon)
  }

  battery(x: number, y: number, volts: number, warning: number, cells?: number) {
    // The original reads an uninitialized value when the percentage is unknown.
    const percent = this.s.hasPercent ? this.s.percent : 0
    const icon = this.symbol('BATT_FULL') + trunc((100 - percent) / 16.6)
    let voltage = f(volts)

    if (cells !== undefined) {
      this.memory.maxBatteryVoltage = Math.max(this.memory.maxBatteryVoltage, voltage)

      if (cells < 0) {
        this.write(x, y, false, '%c---%c', icon, this.symbol('VOLT'))

        return
      }

      const count = cells || trunc(this.memory.maxBatteryVoltage * 0.2381 + 1) & 0xff

      voltage = f(voltage / count)
    }

    const number = cells === undefined ? '%2.1f' : '%1.2f'
    const isLow = voltage < warning

    if (this.s.hasPercent) {
      this.write(x, y, isLow, `%c${number}%c`, icon, voltage, this.symbol('VOLT'))
    } else {
      this.write(x, y, isLow, `${number}%c`, voltage, this.symbol('VOLT'))
    }
  }

  current(x: number, y: number, amperes: number) {
    if (!this.s.hasCurrent) {
      this.memory.averageCurrent = 0
    }

    const average = this.memory.averageCurrent
    const filtered = f(average + f(f(amperes) - average) * 0.33)

    this.memory.averageCurrent = filtered
    this.write(x, y, false, filtered < 10 ? '%2.2f%c' : '%2.1f%c', filtered, this.symbol('AMP'))
  }

  consumed(x: number, y: number, milliampereHours: number) {
    const used = this.s.hasConsumed ? f(milliampereHours) : 0

    if (used <= 9999) {
      this.write(x, y, false, '%4d%c', trunc(used), this.symbol('MAH'))
    } else {
      this.write(x, y, false, '%2.2f%c', f(used * f(1e-3)), this.symbol('AH'))
    }
  }

  airspeed(x: number, y: number, isKnown: boolean, metersPerSecond: number) {
    const icons = [this.symbol('ASPD'), this.icon('speed')]

    if (!isKnown) {
      this.write(x, y, false, '%c ---%c', ...icons)

      return
    }

    const isStalling =
      this.setting('W_STALL') >= 0 &&
      this.s.canStall &&
      f(metersPerSecond) < f(this.s.stallAirspeed)

    const speed = trunc(this.scale('speed', metersPerSecond))

    this.write(x, y, isStalling, '%c%4d%c', icons[0], speed, icons[1])
  }

  temperature(x: number, y: number, celsius: number) {
    const value = trunc(this.scale('temperature', celsius))

    this.write(x, y, false, '%3d%c', value, this.icon('temperature'))
  }

  coordinate(x: number, y: number, symbol: SymbolName, value: number) {
    const whole = trunc(value / 1e7)
    const fraction = abs(value) - abs(whole) * 1e7

    this.write(x, y, false, '%c%4d.%07d', this.symbol(symbol), whole, fraction)
  }

  attitude(x: number, y: number, radians: number, symbols: SymbolName[]) {
    const degrees = toDegrees(radians)
    const [level, positive, negative] = symbols
    let symbol = level

    if (degrees > 0.5) {
      symbol = positive
    } else if (degrees < -0.5) {
      symbol = negative
    }

    const value = trunc(abs(degrees))

    this.write(x, y, false, '%c%3d%c', this.symbol(symbol), value, this.symbol('DEGR'))
  }

  climb() {
    return f(this.s.hasVelocity ? -this.s.velocityDown : this.s.climbRate)
  }
}

type Draw = (frame: Frame, x: number, y: number) => void

/** The rows, the columns and the units of the ladders. */
export function ladderSize(params: Params) {
  const units = UNITS[unitsOf(params)]
  const height = 7 + param(params, 'OSD_SB_V_EXT') * 2

  return {
    height,
    /** The row with the values. */
    middle: trunc(height / 2),
    /** An interval is between two long ticks, in the units that are shown. */
    speed: { column: 4, interval: 10, scale: units.speed[1] },
    altitude: {
      column: 16 + param(params, 'OSD_SB_H_OFS'),
      interval: isInFeet(params) ? 20 : 10,
      scale: units.altitude[1],
    },
  }
}

function drawSidebars(o: Frame, x: number, y: number) {
  const speed = o.scale('speed', o.s.hasAirspeed ? o.s.airspeed : 0)
  const altitude = o.scale('altitude', o.s.altitude)
  const size = ladderSize(o.params)
  const { height, middle } = size
  const rightX = x + size.altitude.column

  const ladder = (
    rest: number,
    interval: number,
    column: number,
    drawValue: (row: number) => void,
  ) => {
    let sector = trunc(f(f(rest / interval) * LADDER.length))

    for (let i = 0; i < height; i++) {
      if (i === middle) {
        drawValue(y + i)
      } else {
        o.write(column, y + i, false, '%c', o.symbol(LADDER[sector]))
      }

      sector = (sector + 12) % LADDER.length
    }
  }

  ladder(speed % size.speed.interval, size.speed.interval, x + size.speed.column, (row) =>
    o.write(x, row, false, '%3d%c%c', trunc(speed), o.icon('speed'), o.symbol('SIDEBAR_R_ARROW')),
  )

  if (Number.isNaN(altitude)) {
    return
  }

  const { interval } = size.altitude
  const rest = f(f(altitude % interval) + interval) % interval

  ladder(rest, interval, rightX, (row) =>
    o.write(
      rightX,
      row,
      false,
      '%c%d%c',
      o.symbol('SIDEBAR_L_ARROW'),
      trunc(altitude),
      o.icon('altitude'),
    ),
  )
}

/** The text that is shown, or nothing when the message is old. */
export function messageText({ message, messageAge }: Sensors, params: Params) {
  if (messageAge >= param(params, 'OSD_MSG_TIME') * 1000) {
    return ''
  }

  return untilZero(message)
    .slice(0, 50)
    .replace(/[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/[\t-\r]/g, ' ')
}

/** How many characters are scrolled away. A long message waits, goes to its end, waits and returns. */
export function messageScroll(length: number, age: number, isSmooth = false) {
  const hidden = length - MESSAGE_WIDTH

  if (hidden <= 0) {
    return 0
  }

  const steps = age / MESSAGE_STEP_MS
  const cycles = 2 * MESSAGE_PAUSE + 2 * hidden
  const cycle = (isSmooth ? steps : trunc(steps)) % cycles
  const position = cycle < cycles / 2 ? cycle - MESSAGE_PAUSE : cycles - cycle

  return Math.min(hidden, Math.max(0, position))
}

function drawMessage(o: Frame, x: number, y: number) {
  const text = messageText(o.s, o.params)
  const start = messageScroll(text.length, o.s.messageAge)

  o.send(x, y, text.slice(start, start + MESSAGE_WIDTH))
}

/** How many rows the horizon is above the crosshair. */
export const horizonOffset = (pitch: number) =>
  Math.min(MAX_PITCH, Math.max(-MAX_PITCH, -pitch)) * ROWS_PER_RADIAN

/** The horizon and the ladders are written in single characters, the crosshair and the values not. */
export const isMovingPart = ({ text }: Write) => text.length === 1

function drawHorizon(o: Frame, x: number, y: number) {
  let roll = f(o.s.roll)
  let pitch = f(-o.s.pitch)
  const isInverted = abs(roll) >= f(90 * (Math.PI / 180))

  if (isInverted && o.hasOption('aviationHorizon')) {
    pitch = -pitch
  }

  if (o.hasOption('invertedRoll')) {
    roll = -roll
  }

  pitch = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, pitch))
  const ky = f(Math.sin(roll))
  const kx = f(Math.cos(roll))
  const offset = f(pitch * ROWS_PER_RADIAN)

  if (abs(ky) < abs(kx)) {
    const slope = f(ky / kx)
    const steps = o.symbol('AH_H_COUNT')

    for (let dx = -HORIZON_REACH; dx <= HORIZON_REACH; dx++) {
      const position = f(f(f(f(o.tileRatio * dx) * slope) + offset) + 0.5)
      const dy = floor(position)
      const step = trunc(f(f(position - dy) * steps))

      if (abs(dy) > HORIZON_REACH) {
        continue
      }

      o.write(x + dx, y - dy, isInverted, '%c', o.symbol('AH_H_START') + steps - 1 - step)
    }
  } else {
    const slope = f(kx / ky)
    const steps = o.symbol('AH_V_COUNT')

    for (let dy = -HORIZON_REACH; dy <= HORIZON_REACH; dy++) {
      const position = f(f(f(f(dy / o.tileRatio) - offset) * slope) + 0.5)
      const dx = floor(position)
      const step = trunc(f(f(position - dx) * steps))

      if (abs(dx) > HORIZON_REACH) {
        continue
      }

      o.write(x + dx, y - dy, isInverted, '%c', o.symbol('AH_V_START') + step)
    }
  }

  if (!o.hasOption('noCrosshair')) {
    const parts = (['AH_CENTER_LINE_LEFT', 'AH_CENTER', 'AH_CENTER_LINE_RIGHT'] as const).map(
      (name) => o.symbol(name),
    )

    o.write(x - 1, y, false, '%c%c%c', ...parts)
  }
}

function drawCompass(o: Frame, x: number, y: number) {
  const interval = 36000 / COMPASS.length
  const yaw = trunc(toCentidegrees(wrapTurn(f(o.s.yaw))))
  const center = trunc((yaw + interval / 2) / interval)

  for (let i = -4; i <= 4; i++) {
    const sector = (center + i + COMPASS.length) % COMPASS.length

    o.write(x + i, y, false, '%c', o.symbol(COMPASS[sector]))
  }
}

function drawHome(o: Frame, x: number, y: number) {
  if (!o.s.hasHome) {
    o.write(x, y, true, '%c', o.symbol('HOME'))

    return
  }

  const distance = f(o.s.homeDistance)
  const angle = distance < 2 ? 0 : trunc(f(f(o.s.homeBearing) - toCentidegrees(o.s.yaw)))

  o.write(x, y, false, '%c%c', o.symbol('HOME'), o.arrow(angle))
  o.distance(x + 2, y, distance)
}

function drawWaypoint(o: Frame, x: number, y: number) {
  const distance = f(o.s.waypointDistance)
  const angle = distance < 2 ? 0 : trunc(f(f(o.s.waypointBearing) - toCentidegrees(o.s.yaw)))

  o.write(x, y, false, '%c%2u%c', o.symbol('WPNO'), o.s.waypointNumber, o.arrow(angle))
  o.distance(x + 4, y, distance)
}

function climbSymbol(climb: number): SymbolName {
  if (climb > 3) {
    return 'UP_UP'
  }

  if (climb >= 0) {
    return 'UP'
  }

  return climb >= -3 ? 'DOWN' : 'DOWN_DOWN'
}

function drawVerticalSpeed(o: Frame, x: number, y: number) {
  const climb = o.climb()
  const symbol = climbSymbol(climb)
  const speed = o.scale('climb', abs(climb))
  const isAviation = o.units === AVIATION
  const icon = o.icon('climb')

  if (!isAviation && speed < f(9.95)) {
    o.write(x, y, false, '%c%.1f%c', o.symbol(symbol), speed, icon)
  } else {
    const pattern = isAviation ? '%c%4d%c' : '%c%2d%c'

    o.write(x, y, false, pattern, o.symbol(symbol), roundAway(speed), icon)
  }
}

function drawStatistics(o: Frame, x: number, y: number) {
  o.write(x + 2, y, false, 'MAX')
  o.write(x, y + 1, false, '%c', o.symbol('GSPD'))
  o.write(x + 1, y + 1, false, '%4d%c', trunc(o.scale('speed', o.s.maxSpeed)), o.icon('speed'))
  o.write(x, y + 2, false, '%5.1f%c', f(o.s.maxCurrent), o.symbol('AMP'))
  o.altitude(x, y + 3, '%5d%c', o.s.maxAltitude)
  o.write(x, y + 4, false, '%c', o.symbol('HOME'))
  o.distance(x + 1, y + 4, o.s.maxDistance)
  o.write(x, y + 5, false, '%c', o.symbol('DIST'))
  o.distance(x + 1, y + 5, o.s.distance)
}

function drawEscRpm(o: Frame, x: number, y: number) {
  if (!o.s.hasEsc) {
    return
  }

  const thousands = f(f(o.s.escRpm) * f(0.001))
  let places = 0

  if (thousands < 9.995) {
    places = 2
  } else if (thousands < 99.95) {
    places = 1
  }

  o.write(x, y, false, `%.${places}f%c%c`, thousands, o.symbol('KILO'), o.symbol('RPM'))
}

function drawTransmitterPower(o: Frame, x: number, y: number) {
  const { radioPower: power } = o.s

  const [milliwatts, watts] = o.hasBetaflightLetters
    ? [`${String.fromCharCode(o.symbol('ALT_M'))}W`, 'W']
    : [String.fromCharCode(o.symbol('MW')), String.fromCharCode(o.symbol('WATT'))]

  if (power <= 0) {
    o.write(x, y, false, '---%s', milliwatts)
  } else if (power < 1000) {
    o.write(x, y, false, '%3d%s', power, milliwatts)
  } else {
    o.write(x, y, false, '%.2f%s', f(power * f(0.001)), watts)
  }
}

function drawRssiDbm(o: Frame, x: number, y: number) {
  const { radioRssi: rssi } = o.s
  const isLow = -rssi < o.setting('W_RSSI')
  const unit = o.hasBetaflightLetters ? 'DBM' : String.fromCharCode(o.symbol('DBM'))

  o.write(x, y, isLow, '%c', o.symbol('RSSI'))

  if (rssi >= 0) {
    o.write(x + 1, y, isLow, '%4d%s', -rssi, unit)
  } else {
    o.write(x + 1, y, isLow, '----%s', unit)
  }
}

function drawSignalToNoise(o: Frame, x: number, y: number) {
  const { radioSnr: snr } = o.s
  const isLow = snr < o.setting('W_SNR')

  const [icon, unit] = o.hasBetaflightLetters
    ? ['SNR', 'DB']
    : [o.symbol('SNR'), o.symbol('DB')].map((code) => String.fromCharCode(code))

  if (snr === -128) {
    o.write(x, y, isLow, '%s---%s', icon, unit)
  } else {
    o.write(x, y, isLow, '%s%3d%s', icon, snr, unit)
  }
}

function drawAntenna(o: Frame, x: number, y: number) {
  const { radioAntenna: antenna } = o.s
  const icon = o.hasBetaflightLetters ? 'ANT' : String.fromCharCode(o.symbol('ANT'))

  if (antenna < 0) {
    o.write(x, y, false, '%s-', icon)
  } else {
    o.write(x, y, false, '%s%d', icon, antenna + 1)
  }
}

function drawRadioQuality(o: Frame, x: number, y: number) {
  const { radioQuality: quality, radioMode } = o.s
  const isLow = quality < o.setting('W_LQ')
  const icon = o.hasBetaflightLetters ? 'LQ' : String.fromCharCode(o.symbol('LQ'))
  const hasMode = o.hasOption('radioMode')

  if (quality < 0) {
    o.write(x, y, isLow, hasMode ? '%s--:--' : '%s--', icon)
  } else if (hasMode) {
    o.write(x, y, isLow, '%s%2d:%2d', icon, radioMode, quality)
  } else {
    o.write(x, y, isLow, '%s%2d', icon, quality)
  }
}

function drawEfficiency(o: Frame, x: number, y: number) {
  const speed = o.scale('speed', length(o.s.velocityNorth, o.s.velocityEast))
  const icons = [o.symbol('EFF'), o.symbol('MAH')]

  if (speed > 2 && o.s.hasCurrent) {
    const value = trunc(f(f(1000 * f(o.s.current)) / speed))

    o.write(x, y, false, '%c%3d%c', icons[0], value, icons[1])
  } else {
    o.write(x, y, false, '%c---%c', ...icons)
  }
}

function drawClimbEfficiency(o: Frame, x: number, y: number) {
  const climb = Math.max(0, o.climb())
  const current = f(o.s.current)
  const icons = [o.symbol('PTCHUP'), o.symbol('EFF')]

  if (o.s.hasCurrent && current >= 2 ** -23) {
    const value = f(f(f(3.6) * o.scale('climb', climb)) / current)

    o.write(x, y, false, '%c%c%3.1f%c', ...icons, value, o.icon('distance'))
  } else {
    o.write(x, y, false, '%c%c---%c', ...icons, o.icon('distance'))
  }
}

function drawFlaps(o: Frame, x: number, y: number) {
  if (!o.s.hasFlap) {
    return
  }

  const percent = roundAway(Math.min(100, Math.max(0, f(o.s.flap))))
  const { shownFlap } = o.memory
  const isSteady = (shownFlap === 0 && percent <= 1) || (shownFlap === 100 && percent >= 99)

  if (!isSteady) {
    o.memory.shownFlap = percent
  }

  const code = o.symbol('FLAP')
  const label = code ? String.fromCharCode(code) : 'FLAP '

  o.write(x, y, false, '%s%3u%c', label, o.memory.shownFlap, o.symbol('PCNT'))
}

/** In the order ArduPilot draws them, so the later ones cover the earlier ones. */
const ELEMENTS = {
  SIDEBARS: drawSidebars,
  MESSAGE: drawMessage,
  HORIZON: drawHorizon,
  COMPASS: drawCompass,
  ALTITUDE: (o, x, y) => o.altitude(x, y, '%4d%c', o.s.altitude),
  TER_HGT: (o, x, y) => {
    if (!o.s.hasTerrain) {
      o.write(x, y, false, ' ---%c%c', o.icon('altitude'), o.symbol('TERALT'))

      return
    }

    const warning = o.setting('W_TERR')
    const isLow = warning !== -1 && f(o.s.terrainAltitude) < warning

    o.altitude(x, y, '%4d%c%c', o.s.terrainAltitude, isLow)
  },
  RNGF: (o, x, y) => {
    const icon = o.symbol('RNGFD')

    if (o.s.hasRangefinder) {
      const distance = o.scale('distance', o.s.rangefinder)

      o.write(x, y, false, '%c%4.1f%c', icon, distance, o.icon('distance'))
    } else {
      o.write(x, y, false, '%c---%c', icon, o.icon('distance'))
    }
  },
  WAYPOINT: drawWaypoint,
  XTRACK: (o, x, y) => {
    o.write(x, y, false, '%c', o.symbol('XERR'))
    o.distance(x + 1, y, o.s.crosstrack)
  },
  BAT_VOLT: (o, x, y) => o.battery(x, y, o.s.voltage, o.setting('W_BATVOLT')),
  BAT2_VLT: (o, x, y) => o.battery(x, y, o.s.voltage2, o.setting('W_BATVOLT')),
  AVGCELLV: (o, x, y) =>
    o.battery(x, y, o.s.voltage, o.setting('W_AVGCELLV'), o.setting('CELL_COUNT')),
  ACRVOLT: (o, x, y) =>
    o.battery(x, y, o.s.restingVoltage, o.setting('W_ACRVOLT'), o.setting('CELL_COUNT')),
  RESTVOLT: (o, x, y) => o.battery(x, y, o.s.restingVoltage, o.setting('W_RESTVOLT')),
  RSSI: (o, x, y) => {
    const percent = trunc(f(f(o.s.rssi) * 100))

    o.write(x, y, percent < o.setting('W_RSSI'), '%c%2d', o.symbol('RSSI'), percent)
  },
  LINK_Q: (o, x, y) => {
    if (o.s.linkQuality < 0) {
      o.write(x, y, false, '%c--', o.symbol('LQ'))
    } else {
      o.write(x, y, false, '%c%2d', o.symbol('LQ'), o.s.linkQuality)
    }
  },
  CURRENT: (o, x, y) => o.current(x, y, o.s.current),
  BATUSED: (o, x, y) => o.consumed(x, y, o.s.consumed),
  BAT2USED: (o, x, y) => o.consumed(x, y, o.s.consumed2),
  SATS: (o, x, y) => {
    const { satellites } = o.s
    const isLow = satellites < o.setting('W_NSAT') || o.s.gpsStatus < GPS_STATUS.fix3d

    o.write(x, y, isLow, '%c%c%2u', o.symbol('SAT_L'), o.symbol('SAT_R'), satellites)
  },
  FLTMODE: (o, x, y) =>
    o.write(x, y, false, '%s%c', o.s.mode, o.symbol(o.s.isArmed ? 'ARMED' : 'DISARMED')),
  GSPEED: (o, x, y) => {
    const { velocityNorth: north, velocityEast: east } = o.s
    const speed = length(north, east)

    o.write(x, y, false, '%c', o.symbol('GSPD'))
    const angle = speed > 1 ? wrapTurn(f(f(Math.atan2(f(east), f(north))) - f(o.s.yaw))) : 0

    o.speed(x + 1, y, angle, speed)
  },
  ASPEED: (o, x, y) => o.airspeed(x, y, o.s.hasAirspeed, o.s.airspeed),
  ASPD1: (o, x, y) => o.airspeed(x, y, o.s.hasAirspeed1, o.s.airspeed1),
  ASPD2: (o, x, y) => o.airspeed(x, y, o.s.hasAirspeed2, o.s.airspeed2),
  VSPEED: drawVerticalSpeed,
  THROTTLE: (o, x, y) => o.write(x, y, false, '%3d%c', o.s.throttle, o.symbol('PCNT')),
  FLAP: drawFlaps,
  HEADING: (o, x, y) =>
    o.write(x, y, false, '%3d%c', trunc(toDegrees(wrapTurn(f(o.s.yaw)))), o.symbol('DEGR')),
  WIND: (o, x, y) => {
    const { windNorth: north, windEast: east } = o.s
    const speed = length(north, east, o.s.windDown)
    const turn = o.hasOption('invertedWind') ? f(Math.PI) : 0

    const angle =
      speed > 1 ? wrapTurn(f(f(turn + f(Math.atan2(f(east), f(north)))) - f(o.s.yaw))) : 0

    o.speed(x + 1, y, angle, speed)
    o.write(x, y, false, '%c', o.symbol('WSPD'))
  },
  HOME: drawHome,
  RPM: (o, x, y) =>
    o.write(x, y, false, '%4d%c', o.s.hasRpm ? trunc(f(o.s.rpm)) : -1, o.symbol('RPM')),
  FENCE: (o, x, y) => {
    if (o.s.isFenceEnabled) {
      o.write(x, y, o.s.isFenceBreached, '%c', o.symbol('FENCE_ENABLED'))
    } else {
      o.write(x, y, false, '%c', o.symbol('FENCE_DISABLED'))
    }
  },
  ROLL: (o, x, y) => o.attitude(x, y, o.s.roll, ['ROLL0', 'ROLLR', 'ROLLL']),
  PITCH: (o, x, y) => o.attitude(x, y, o.s.pitch, ['PTCH0', 'PTCHUP', 'PTCHDWN']),
  TEMP: (o, x, y) => o.temperature(x, y, o.s.temperature),
  BTEMP: (o, x, y) => o.temperature(x, y, o.s.temperature2),
  ATEMP: (o, x, y) => {
    if (o.s.hasAirspeed1) {
      o.temperature(x, y, o.s.airspeedTemperature)
    } else {
      o.write(x, y, false, '--%c', o.icon('temperature'))
    }
  },
  HDOP: (o, x, y) => {
    const icons = [o.symbol('HDOP_L'), o.symbol('HDOP_R')]

    o.write(x, y, false, '%c%c%3.2f', ...icons, f(o.s.hdop * f(0.01)))
  },
  FLTIME: (o, x, y) => {
    const { flightTime } = o.s

    o.write(x, y, false, '%c%3u:%02u', o.symbol('FLY'), trunc(flightTime / 60), flightTime % 60)
  },
  CLK: (o, x, y) => {
    if (o.s.hasClock) {
      o.write(x, y, false, '%c%02u:%02u', o.symbol('CLK'), o.s.hour, o.s.minute)
    } else {
      o.write(x, y, false, '%c--:--', o.symbol('CLK'))
    }
  },
  VTX_PWR: (o, x, y) =>
    o.write(x, y, !o.s.isVtxReady, '%4u%c', o.s.isVtxInPit ? 0 : o.s.vtxPower, o.symbol('MW')),
  ESCTEMP: (o, x, y) => {
    if (o.s.hasEsc) {
      o.temperature(x, y, trunc(o.s.escTemperature / 100))
    }
  },
  ESCRPM: drawEscRpm,
  ESCAMPS: (o, x, y) => {
    if (o.s.hasEsc) {
      o.write(x, y, false, '%4.1f%c', f(o.s.escCurrent), o.symbol('AMP'))
    }
  },
  GPSLAT: (o, x, y) => o.coordinate(x, y, 'GPS_LAT', o.s.latitude),
  GPSLONG: (o, x, y) => o.coordinate(x, y, 'GPS_LONG', o.s.longitude),
  PLUSCODE: (o, x, y) =>
    o.write(
      x,
      y,
      false,
      '%s',
      o.s.gpsStatus >= GPS_STATUS.fix2d ? plusCode(o.s.latitude, o.s.longitude) : '--------+--',
    ),
  DIST: (o, x, y) => {
    o.write(x, y, false, '%c', o.symbol('DIST'))
    o.distance(x + 1, y, o.s.distance)
  },
  STATS: drawStatistics,
  CLIMBEFF: drawClimbEfficiency,
  EFF: drawEfficiency,
  CALLSIGN: (o, x, y) => o.write(x, y, false, '%s', o.s.callsign),
  CURRENT2: (o, x, y) => o.current(x, y, o.s.current2),
  RC_PWR: drawTransmitterPower,
  RSSIDBM: drawRssiDbm,
  RC_SNR: drawSignalToNoise,
  RC_ANT: drawAntenna,
  RC_LQ: drawRadioQuality,
} satisfies Record<string, Draw>

export type ElementId = keyof typeof ELEMENTS

export const ELEMENT_IDS = Object.keys(ELEMENTS) as ElementId[]

export const createMemory = (): Memory => ({
  averageCurrent: 0,
  maxBatteryVoltage: 0,
  shownFlap: 0,
})

export const hasInvertedRoll = (params: Params) =>
  (param(params, 'OSD_OPTIONS') & OPTION.invertedRoll) !== 0

/** The pitch is then turned around in inverted flight. */
export const hasAviationHorizon = (params: Params) =>
  (param(params, 'OSD_OPTIONS') & OPTION.aviationHorizon) !== 0

/** Returns what each enabled element of a screen sends to the goggles, in order. */
export function drawScreen(
  params: Params,
  screen: number,
  sensors: Sensors,
  memory: Memory,
  isBlinkHidden: boolean,
  video?: VideoSystem,
): DrawnElement<ElementId>[] {
  return ELEMENT_IDS.flatMap((id) => {
    const { isEnabled, x, y } = elementOf(params, screen, id)

    if (!isEnabled) {
      return []
    }

    const frame = new Frame(params, sensors, memory, isBlinkHidden, video)

    ELEMENTS[id](frame, x & 0xff, y & 0xff)

    return [{ id, writes: frame.writes }]
  })
}
