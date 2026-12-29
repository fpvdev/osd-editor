import { spaces, symbolText, zeros } from '../osd/firmware'
import type { SpeedUnit } from '../osd/speedUnits'

import type { Settings, Units } from './settings'

export const symbol = symbolText('inav')

const { abs, fround, trunc } = Math

interface NumberFormat {
  /** How many characters the number takes. */
  length: number
  decimals?: number
  /** Divides numbers that do not fit. */
  scale?: number
  scaledDecimals?: number
  hasLeadingZeros?: boolean
}

const digitOf = (text: string, position: 'TRAILING' | 'LEADING') =>
  symbol(`ZERO_HALF_${position}_DOT`, Number(text))

/** With the font of Betaflight INAV writes numbers without its own symbols. */
export const hasPlainDigits = ({ symbols }: Settings) => symbols === 'betaflight'

/** Two digits around the decimal point carry a half of it each, so that it does not take a cell. */
export const joinDecimals = (whole: string, decimals: string) =>
  decimals
    ? whole.slice(0, -1) +
      digitOf(whole.slice(-1), 'TRAILING') +
      digitOf(decimals[0], 'LEADING') +
      decimals.slice(1)
    : whole

/** osdFormatCentiNumber: formats hundredths. */
export function formatNumber(hundredths: number, format: NumberFormat, settings: Settings) {
  const { decimals = 0, scale = 0, scaledDecimals = 0, hasLeadingZeros = false } = format
  const value = abs(trunc(hundredths))
  const isNegative = trunc(hundredths) < 0
  const isPlain = hasPlainDigits(settings)
  const length = format.length - (isNegative ? 1 : 0) - (isPlain ? 1 : 0)
  const isScaled = scale > 0 && String(trunc(value / 100)).length > length
  const divisor = isScaled ? 100 * trunc(scale) : 100
  const whole = String(trunc(trunc(value / 100) / (divisor / 100)))
  const room = length - whole.length
  const places = Math.max(0, Math.min(room, isScaled ? scaledDecimals : decimals, 3))
  const thousandths = trunc(((value % divisor) * 1000) / divisor)
  const fraction = zeros(thousandths, 3).slice(0, places)
  const plainNumber = fraction ? `${whole}.${fraction}` : whole
  const number = (isNegative ? '-' : '') + (isPlain ? plainNumber : joinDecimals(whole, fraction))
  const text = number.padStart(format.length, hasLeadingZeros ? '0' : ' ')

  return { text: text.slice(0, format.length), isScaled }
}

export function withUnit(
  hundredths: number,
  format: NumberFormat,
  settings: Settings,
  unit: string,
  scaledUnit = unit,
) {
  const { text, isScaled } = formatNumber(hundredths, format, settings)

  return text + symbol(isScaled ? scaledUnit : unit)
}

const FEET_PER_MILE = 5280
const FEET_PER_NAUTICAL_MILE = 6076
const METERS_PER_KILOMETER = 1000

export const isMetric = (units: Units) => units === 'metric' || units === 'metric-mph'

export const toFeet = (value: number) => trunc(fround(value / fround(0.3048)))

/** Converts centimeters to hundredths of the shown unit, and tells what is too long for it. */
export function toDistance(centimeters: number, units: Units) {
  if (isMetric(units)) {
    return { value: centimeters, scale: METERS_PER_KILOMETER, unit: 'M', scaledUnit: 'KM' }
  }

  const isAviation = units === 'aviation'

  return {
    value: toFeet(centimeters),
    scale: isAviation ? FEET_PER_NAUTICAL_MILE : FEET_PER_MILE,
    unit: 'FT',
    scaledUnit: isAviation ? 'NM' : 'MI',
  }
}

/** osdFormatDistanceSymbol. */
export function distance(centimeters: number, settings: Settings, length: number, decimals = 0) {
  const { value, scale, unit, scaledUnit } = toDistance(centimeters, settings.units)

  if (hasPlainDigits(settings)) {
    const format = { length: 4, decimals, scale, scaledDecimals: 3 }
    const isMiles = scaledUnit !== 'KM'

    return withUnit(value, format, settings, `ALT_${unit}`, isMiles ? 'MI' : 'ALT_KM')
  }

  const format = { length, decimals, scale, scaledDecimals: 3 }

  return withUnit(value, format, settings, `DIST_${unit}`, `DIST_${scaledUnit}`)
}

/** osdFormatAltitudeSymbol. */
export function altitude(centimeters: number, settings: Settings) {
  const { units, altitudeDigits } = settings
  const hasSign = centimeters < 0
  const isPlain = hasPlainDigits(settings)
  const scaledFeet = isPlain ? 'ALT_FT' : 'ALT_KFT'
  const [unit, scaledUnit] = isMetric(units) ? ['ALT_M', 'ALT_KM'] : ['ALT_FT', scaledFeet]
  const value = isMetric(units) ? centimeters : toFeet(centimeters)
  const length = altitudeDigits + (hasSign ? 1 : 0) + (isPlain ? 1 : 0)
  const format = { length, scale: 1000, scaledDecimals: 2 }

  return (hasSign ? '' : ' ') + withUnit(value, format, settings, unit, scaledUnit)
}

const SPEEDS: Record<Units, { factor: number; unit: string }> = {
  imperial: { factor: 2.2369363, unit: 'MPH' },
  'metric-mph': { factor: 2.2369363, unit: 'MPH' },
  uk: { factor: 2.2369363, unit: 'MPH' },
  metric: { factor: 3.6, unit: 'KMH' },
  aviation: { factor: 1.943845, unit: 'KT' },
}

const toSpeed = (value: number, units: Units) => fround(trunc(value) * fround(SPEEDS[units].factor))

export const SPEED_UNITS: Record<Units, SpeedUnit> = {
  imperial: 'mph',
  'metric-mph': 'mph',
  uk: 'mph',
  metric: 'km/h',
  aviation: 'kt',
}

/** osdFormatVelocityStr. */
export function speed(centimeters: number, units: Units, is3d = false) {
  const value = trunc(fround(toSpeed(centimeters, units) / 100))

  return spaces(value, 3) + symbol((is3d ? '3D_' : '') + SPEEDS[units].unit)
}

/** osdFormatWindSpeedStr. */
export function windSpeed(centimeters: number, settings: Settings, isUncertain: boolean) {
  const { units, isWindInMetersPerSecond } = settings
  const isPlain = units === 'metric' && isWindInMetersPerSecond
  const value = isPlain ? centimeters : toSpeed(centimeters, units)
  const unit = symbol(isPlain ? 'MS' : SPEEDS[units].unit)

  return formatNumber(value, { length: 3, decimals: 2 }, settings).text + (isUncertain ? '*' : unit)
}

const MINUTES_SHOWN = 100

/** osdFormatTime. Shows hours when the minutes do not fit. */
export function time(seconds: number, minuteSymbol: string, hourSymbol: string) {
  const isLong = seconds >= MINUTES_SHOWN * 60
  const value = isLong ? trunc(seconds / 60) : seconds

  return symbol(isLong ? hourSymbol : minuteSymbol) + clock(value)
}

export const clock = (value: number) =>
  `${zeros(trunc(value / 60) % 100, 2)}:${zeros(trunc(value % 60), 2)}`

const DEGREE = 1e7

export function coordinate(value: number, settings: Settings) {
  const digits = settings.coordinateDigits
  const whole = (value < 0 ? '-' : '') + trunc(abs(value) / DEGREE)
  const decimals = abs(value) % DEGREE

  const text = hasPlainDigits(settings)
    ? `${whole}.${zeros(decimals, 6)}`
    : joinDecimals(whole, zeros(decimals, 7))

  return text.padEnd(digits, '0').slice(0, digits)
}

export const toHeadingAngle = (degrees: number) => ((degrees % 360) + 360) % 360

/** Between -180 and 180. */
export function toSignedAngle(degrees: number) {
  const angle = toHeadingAngle(degrees)

  return angle > 180 ? angle - 360 : angle
}

/** osdGridDrawDirArrow. */
export const arrow = (degrees: number) =>
  symbol('ARROW_UP', trunc((toHeadingAngle(trunc(degrees + 11)) * 2) / 45))

/** osdDrawDirCardinal. In the fonts of DJI the first symbol points forward. */
export function cardinal(degrees: number, { symbols }: Settings) {
  const turn = symbols === 'dji' ? 0 : 180

  return symbol('HUD_CARDINAL', trunc(toHeadingAngle(trunc(degrees) + turn) / 30) % 12)
}
