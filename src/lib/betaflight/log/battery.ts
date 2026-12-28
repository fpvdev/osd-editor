import type { Blackbox } from '../../blackbox/blackbox'
import { cellVoltages, type readPower } from '../../blackbox/readers/power'
import { carryFlights, sessionFinder } from '../../blackbox/sessions'
import { follow } from '../../log/carry'
import type { Readings } from '../readings'

const MOST_CELLS = 8

/** Seconds that the shown voltage takes to follow a change. */
const DELAY = 3 / (2 * Math.PI)

type Alert = Readings['battery']

interface Limits {
  warning: number
  critical: number
}

/** batteryUpdateVoltageState() of battery.c */
function nextAlert(alert: Alert, voltage: number, { warning, critical }: Limits): Alert {
  if (alert === 'ok') {
    return voltage < warning ? 'warning' : 'ok'
  }

  if (alert === 'critical') {
    return voltage > critical ? 'warning' : 'critical'
  }

  if (voltage < critical) {
    return 'critical'
  }

  return voltage > warning ? 'ok' : 'warning'
}

/** Tells what the battery has and when it is low. */
export function readBattery(log: Blackbox, { voltageAt }: ReturnType<typeof readPower>) {
  const findSession = sessionFinder(log)

  const packs = log.sessions.map(({ settings, start }) => {
    const reference = Number(settings.get('vbatref')) || voltageAt(start)
    const [critical, warning, full] = cellVoltages(settings)
    const cells = Math.min(MOST_CELLS, Math.trunc(reference / full) + 1)

    return { cells, critical: critical * cells, warning: warning * cells }
  })

  const initial = { voltage: null as number | null, alert: 'ok' as Alert }

  const stateAt = carryFlights(log, initial, ({ voltage: before, alert }, time) => {
    const measured = voltageAt(time)
    const voltage = follow(before ?? measured, measured, DELAY)

    return { voltage, alert: nextAlert(alert, voltage, packs[findSession(time)]) }
  })

  return (time: number) => {
    const { alert, voltage } = stateAt(time)
    const shown = Math.round(voltage ?? 0)

    return {
      battery: alert,
      voltage: shown,
      cellVoltage: Math.trunc(shown / packs[findSession(time)].cells),
    }
  }
}
