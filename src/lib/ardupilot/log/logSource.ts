import type { FlightLog } from '../../log/flightLog'
import type { LogTable } from '../../log/series'
import { shorten } from '../../mavlink/paramFile'
import { ParamsError } from '../../values'
import { checkScreens } from '../file'
import type { Params } from '../params'

import { readTables } from './dataflash'
import { firmwareText } from './messages'
import { aircraftOf, vehicleOf, type Vehicle } from './modes'
import { instanceOf, tableOf } from './tables'

const MESSAGES = [
  'ARM',
  'ARSP',
  'ATT',
  'AETR',
  'BARO',
  'BAT',
  'CMD',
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

type MessageName = (typeof MESSAGES)[number]

/** The records of a log and what all its readers need. */
export interface LogSource {
  /** It is empty when the log has no such records. */
  table: (name: MessageName) => LogTable
  /** The records of the first GPS. */
  gps: LogTable
  params: Params
  /** The value of a parameter, or 0 when there is none. */
  setting: (name: string) => number
  vehicle: Vehicle
  isPlane: boolean
  aircraft: FlightLog['aircraft']
  /** Seconds since the flight controller started. */
  start: number
  end: number
}

function readParams(table: LogTable): Params {
  const { Name: names = [] } = table.texts
  const { Value: values = [] } = table.numbers

  return new Map(names.map((name, i) => [name, shorten(values[i])]))
}

/** Throws when there is no flight that the OSD can show. */
export function readSource(buffer: ArrayBuffer): LogSource {
  const tables = readTables(buffer, MESSAGES)
  const table = (name: MessageName) => tableOf(tables, name)

  if (table('PARM').times.length === 0) {
    throw new ParamsError(
      'This is not a flight log. Choose a .bin file of ArduPilot, or a blackbox file of INAV or Betaflight.',
    )
  }

  if (table('ATT').times.length === 0) {
    throw new ParamsError('There is no flight in this log.')
  }

  const params = readParams(table('PARM'))

  checkScreens(params)

  const firmware = firmwareText(table('MSG'))
  const vehicle = vehicleOf(firmware)
  const edges = [...tables.values()].flatMap(({ times }) => [times[0], times.at(-1)])

  return {
    table,
    gps: instanceOf(table('GPS'), 0),
    params,
    setting: (name) => params.get(name) ?? 0,
    vehicle,
    isPlane: vehicle === 'plane',
    aircraft: aircraftOf(firmware),
    start: table('ATT').times[0],
    end: Math.max(...edges.filter((time) => time !== undefined)),
  }
}
