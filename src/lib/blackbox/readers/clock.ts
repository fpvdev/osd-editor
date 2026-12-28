import type { Blackbox } from '../blackbox'
import { sessionFinder } from '../sessions'

const DATE = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(\.\d+)?/

/** Reads the time as the clock on the ground showed it, whatever the time zone is. */
function parseDate(text = '') {
  const [, year, month, day, hours, minutes, seconds, fraction] = (DATE.exec(text) ?? []).map(
    Number,
  )

  // Without a GPS the clock begins at zero.
  return year > 0
    ? new Date(year, month - 1, day, hours, minutes, seconds, (fraction || 0) * 1000)
    : null
}

/** The date by the clock of the flight controller. Null when it was not set. */
export function readDates(log: Blackbox) {
  const find = sessionFinder(log)
  const starts = log.sessions.map(({ settings }) => parseDate(settings.get('Log start datetime')))

  return (time: number) => {
    const index = find(time)
    const start = starts[index]

    return start && new Date(start.getTime() + (time - log.sessions[index].start) * 1000)
  }
}
