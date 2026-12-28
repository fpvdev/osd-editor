import type { LogTable, LogTables } from './dataflash'

/** Values of one column, in the order of time. */
export interface Series {
  times: number[]
  values: number[]
}

/** The last record that is not later than the time, or -1. */
export function indexAt(times: number[], time: number) {
  let low = 0
  let high = times.length

  while (low < high) {
    const middle = (low + high) >> 1

    if (times[middle] <= time) {
      low = middle + 1
    } else {
      high = middle
    }
  }

  return low - 1
}

/** The value that was logged last. Before the first record it is the first one. */
export function valueAt({ times, values }: Series, time: number, missing: number) {
  return values[Math.max(0, indexAt(times, time))] ?? missing
}

/** Logs have fewer records than the OSD has frames, so moving values are filled in. */
function between(series: Series, time: number, missing: number, turn?: number) {
  const { times, values } = series
  const i = indexAt(times, time)

  if (i < 0 || i === times.length - 1) {
    return valueAt(series, time, missing)
  }

  const change = values[i + 1] - values[i]
  const shortest = turn ? change - turn * Math.round(change / turn) : change

  return values[i] + (shortest * (time - times[i])) / (times[i + 1] - times[i])
}

export const smoothAt = (series: Series, time: number, missing: number) =>
  between(series, time, missing)

/** For degrees, which go from 360 to 0. */
export const smoothAngleAt = (series: Series, time: number) => between(series, time, 0, 360)

const EMPTY: LogTable = { times: [], numbers: {}, texts: {} }

export const tableOf = (tables: LogTables, name: string) => tables.get(name) ?? EMPTY

/** Leaves the records where the condition is true. */
export function filterTable(table: LogTable, isKept: (index: number) => boolean): LogTable {
  const kept = table.times.flatMap((_, i) => (isKept(i) ? [i] : []))
  const pick = <T>(column: T[]) => kept.map((i) => column[i])

  const pickAll = <T>(columns: Record<string, T[]>) =>
    Object.fromEntries(Object.entries(columns).map(([name, column]) => [name, pick(column)]))

  return {
    times: pick(table.times),
    numbers: pickAll(table.numbers),
    texts: pickAll(table.texts),
  }
}

/** The records of one battery, sensor or filter. Its column has had several names. */
export function instanceOf(table: LogTable, instance: number) {
  const { numbers } = table
  const column = numbers.I ?? numbers.Inst ?? numbers.Instance ?? numbers.C

  return column ? filterTable(table, (i) => column[i] === instance) : table
}

export const seriesOf = ({ times, numbers }: LogTable, column: string): Series =>
  numbers[column] ? { times, values: numbers[column] } : { times: [], values: [] }

/** Puts the records of several series in the order of time. */
export function joinSeries(all: Series[]): Series {
  const records = all
    .flatMap(({ times, values }) => times.map((time, i) => ({ time, value: values[i] })))
    .toSorted((a, b) => a.time - b.time)

  return { times: records.map(({ time }) => time), values: records.map(({ value }) => value) }
}
