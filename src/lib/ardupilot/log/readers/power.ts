import { seriesOf, valueAt } from '../../../log/series'
import type { LogSource } from '../logSource'
import { instanceOf } from '../tables'

const PERCENT_UNKNOWN = 255
const FLAP_FUNCTIONS = [2, 3]

/** The batteries. */
export function readBatteries({ table }: LogSource) {
  const [battery, battery2] = [0, 1].map((i) => instanceOf(table('BAT'), i))
  const voltage = seriesOf(battery, 'Volt')
  const restingVoltage = seriesOf(battery, 'VoltR')
  const current = seriesOf(battery, 'Curr')
  const consumed = seriesOf(battery, 'CurrTot')
  const percent = seriesOf(battery, 'RemPct')
  const voltage2 = seriesOf(battery2, 'Volt')
  const current2 = seriesOf(battery2, 'Curr')
  const consumed2 = seriesOf(battery2, 'CurrTot')

  const batteriesAt = (time: number) => {
    const load = valueAt(current, time, NaN)
    const used = valueAt(consumed, time, NaN)
    const left = valueAt(percent, time, PERCENT_UNKNOWN)

    return {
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
    }
  }

  return {
    batteriesAt,
    highestVoltage: voltage.values.reduce((highest, value) => Math.max(highest, value), 0),
  }
}

/** The throttle and what the motors tell. */
export function readMotors({ table, setting, isPlane }: LogSource) {
  const throttle = seriesOf(table('CTUN'), 'ThO')
  const minThrottle = setting('THR_MIN') < 0 ? -100 : 0
  const rpm = seriesOf(instanceOf(table('RPM'), 0), 'RPM')
  const esc = instanceOf(table('ESC'), Math.max(0, setting('OSD1_ESC_IDX') - 1))
  const escTemperature = seriesOf(esc, 'Temp')
  const escRpm = seriesOf(esc, 'RPM')
  const escCurrent = seriesOf(esc, 'Curr')

  const throttleAt = (time: number) => {
    const value = valueAt(throttle, time, 0)

    return Math.trunc(isPlane ? Math.min(100, Math.max(minThrottle, value)) : value * 100)
  }

  return (time: number) => ({
    throttle: throttleAt(time),
    hasRpm: rpm.times.length > 0,
    rpm: valueAt(rpm, time, 0),
    hasEsc: esc.times.length > 0,
    escTemperature: valueAt(escTemperature, time, 0) * 100,
    escRpm: valueAt(escRpm, time, 0),
    escCurrent: valueAt(escCurrent, time, 0) || 0,
  })
}

export function readFlap({ table, params }: LogSource) {
  const flap = seriesOf(table('AETR'), 'Flap')

  const hasFlap = [...params].some(
    ([name, value]) => /^SERVO\d+_FUNCTION$/.test(name) && FLAP_FUNCTIONS.includes(value),
  )

  return (time: number) => ({ hasFlap, flap: valueAt(flap, time, 0) })
}
