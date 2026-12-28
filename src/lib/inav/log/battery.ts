import type { Blackbox } from '../../blackbox/blackbox'
import { cellVoltages, type readPower } from '../../blackbox/readers/power'
import { carryFlights, sessionFinder } from '../../blackbox/sessions'
import type { Readings } from '../readings'

/** Hundredths of a volt. */
const CELL_DETECTION = 430
const HYSTERESIS = 10
const FULL_CELL_DIFFERENCE = 10

const MOST_CELLS = 12
/** There are no batteries with 7, 9 and 11 cells, so INAV takes them for larger ones. */
const UNUSUAL_COUNTS = [7, 9, 11]

function countCells(voltage: number) {
  const count = Math.trunc(voltage / CELL_DETECTION) + 1

  return Math.min(MOST_CELLS, UNUSUAL_COUNTS.includes(count) ? count + 1 : count)
}

type Alert = Readings['battery']

interface Limits {
  warning: number
  critical: number
}

/** checkBatteryVoltageState() of battery.c */
function nextAlert(alert: Alert, voltage: number, { warning, critical }: Limits): Alert {
  if (alert === 'ok') {
    return voltage <= warning - HYSTERESIS ? 'warning' : 'ok'
  }

  if (alert === 'critical') {
    return voltage > critical + HYSTERESIS ? 'warning' : 'critical'
  }

  if (voltage <= critical - HYSTERESIS) {
    return 'critical'
  }

  return voltage > warning + HYSTERESIS ? 'ok' : 'warning'
}

/** Tells how full the battery is. */
export function readBattery(log: Blackbox, { voltageAt }: ReturnType<typeof readPower>) {
  const findSession = sessionFinder(log)

  const packs = log.sessions.map(({ settings, start }) => {
    const reference = Number(settings.get('vbatref')) || voltageAt(start)
    const cells = countCells(reference)

    const [critical, warning, full] = cellVoltages(settings).map((voltage) => voltage * cells)

    return {
      cells,
      critical,
      warning,
      full,
      isFullAtStart: reference >= full - cells * FULL_CELL_DIFFERENCE,
    }
  })

  const packAt = (time: number) => packs[findSession(time)]

  const alertAt = carryFlights(log, 'ok' as Alert, (alert, time) =>
    nextAlert(alert, voltageAt(time), packAt(time)),
  )

  return (time: number) => {
    const { cells, critical, full, isFullAtStart } = packAt(time)
    const voltage = voltageAt(time)
    const percent = Math.trunc(((voltage - critical) * 100) / (full - critical))

    return {
      cells,
      battery: alertAt(time),
      isBatteryFullAtStart: isFullAtStart,
      percent: Math.min(100, Math.max(0, percent)),
    }
  }
}
