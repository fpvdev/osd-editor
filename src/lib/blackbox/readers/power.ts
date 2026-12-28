import { carry, STEP } from '../../log/carry'
import { seriesOf, valueAt } from '../../log/series'
import type { Blackbox, Session } from '../blackbox'
import { endOf, sessionFinder, startOf } from '../sessions'

const SECONDS_IN_HOUR = 3600
/** Milliampere hours of a hundredth of an ampere in a second. */
const CHARGE = 10 / SECONDS_IN_HOUR

/** Hundredths of a volt. */
const USUAL_CELL = [330, 350, 420]

/** The critical, the low and the full voltage of a cell. Old versions write tenths of a volt. */
export function cellVoltages(settings: Session['settings']) {
  const values = settings.get('vbatcellvoltage')?.split(',').map(Number) ?? USUAL_CELL

  return values.map((value) => (value < 100 ? value * 10 : value))
}

/**
 * The aircraft uses less before it is armed than at that moment, as the video transmitter saves
 * power. Measured with the OSD in the videos of an airplane and a multirotor.
 */
const GROUND_LOAD = 0.75

interface Used {
  session: number | null
  /** Milliampere hours. */
  charge: number
  /** Milliwatt hours. */
  energy: number
}

/** Reads the battery. The columns have hundredths of a volt and an ampere. */
export function readPower(log: Blackbox, columns: { voltage: string; current: string }) {
  const voltage = seriesOf(log.main, columns.voltage)
  const current = seriesOf(log.main, columns.current)
  const voltageAt = (time: number) => valueAt(voltage, time, 0)
  const currentAt = (time: number) => valueAt(current, time, 0)
  const sessionAt = sessionFinder(log)

  const add = (used: Used, seconds: number, time: number) => {
    const charge = Math.abs(currentAt(time)) * CHARGE * seconds

    return {
      ...used,
      charge: used.charge + charge,
      energy: used.energy + (charge * voltageAt(time)) / 100,
    }
  }

  /** The log begins with the arming, so what was used on the ground before it is a guess. */
  const beginSession = (used: Used, index: number): Used => {
    const { start, clock, isRestarted } = log.sessions[index]

    return isRestarted
      ? add({ session: index, charge: 0, energy: 0 }, clock * GROUND_LOAD, start)
      : add({ ...used, session: index }, (start - log.sessions[index - 1].end) * GROUND_LOAD, start)
  }

  const usedAt = carry(
    startOf(log),
    endOf(log),
    { session: null, charge: 0, energy: 0 } as Used,
    (used, time) => {
      const index = sessionAt(time)
      const begun = index === used.session ? used : beginSession(used, index)

      return time <= log.sessions[index].end ? add(begun, STEP, time) : begun
    },
  )

  return {
    voltageAt,
    currentAt,
    usedAt,
    hasVoltage: voltage.times.length > 0,
    hasCurrent: current.values.some((value) => value !== 0),
  }
}
