import type { LogTable } from '../../log/series'
import { filterTable, type Series } from '../../log/series'

const STARTUP_SECONDS = 10

/** Every log begins with these texts, and the OSD does not show them. */
const STARTUP = [
  /^(Ardu\w+|Rover|Blimp|AntennaTracker) V\d/,
  /^(ChibiOS|NuttX|Param space used|RC Protocol|RCOut): /,
  /^New (mission|rally|fence)$/,
  /^GPS \d+: (probing|detected|specified)/,
  /^u-blox \d+ HW: /,
  /( [\dA-F]{8}){3}$/,
]

const isStartup = (text: string) => STARTUP.some((pattern) => pattern.test(text))

/** Leaves the texts that the flight controller has sent to the OSD. */
export function sentMessages(table: LogTable): LogTable {
  const texts = table.texts.Message ?? []
  const first = table.times[texts.findIndex(isStartup)] ?? 0

  return filterTable(table, (i) => !isStartup(texts[i]) || table.times[i] > first + STARTUP_SECONDS)
}

const firmwarePattern = STARTUP[0]

export const firmwareText = (table: LogTable) =>
  (table.texts.Message ?? []).find((text) => firmwarePattern.test(text)) ?? ''

/** Turns records into zeros and ones, and leaves the ones that tell neither. */
export function switchSeries(times: number[], states: (boolean | null)[]): Series {
  const known = times.flatMap((_, i) => (states[i] === null ? [] : [i]))

  return {
    times: known.map((i) => times[i]),
    values: known.map((i) => Number(states[i])),
  }
}

/** Tells what one of two events means, or null when it is another one. */
export function stateOf<T>(value: T, on: T, off: T) {
  if (value === on) {
    return true
  }

  return value === off ? false : null
}
