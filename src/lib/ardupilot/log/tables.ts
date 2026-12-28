import { filterTable, type LogTable } from '../../log/series'

import type { LogTables } from './dataflash'

const EMPTY: LogTable = { times: [], numbers: {}, texts: {} }

export const tableOf = (tables: LogTables, name: string) => tables.get(name) ?? EMPTY

/** The records of one battery, sensor or filter. Its column has had several names. */
export function instanceOf(table: LogTable, instance: number) {
  const { numbers } = table
  const column = numbers.I ?? numbers.Inst ?? numbers.Instance ?? numbers.C

  return column ? filterTable(table, (i) => column[i] === instance) : table
}
