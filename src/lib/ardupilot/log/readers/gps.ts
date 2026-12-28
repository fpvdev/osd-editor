import { indexAt, seriesOf, valueAt } from '../../../log/series'
import { GPS_STATUS } from '../../sensors'
import { WEEK } from '../clock'
import type { LogSource } from '../logSource'

const GPS_EPOCH = 315964800
const LEAP_SECONDS = 18

/** The time of day, which the flight controller gets from the GPS. */
function readClock({ gps, setting }: LogSource) {
  const { GWk: weeks, GMS: milliseconds } = gps.numbers
  const zone = setting('BRD_RTC_TZ_MIN') * 60

  return (time: number) => {
    const i = Math.max(0, indexAt(gps.times, time))
    const week = weeks?.[i] ?? 0
    const seconds = (milliseconds?.[i] ?? 0) / 1000 + time - (gps.times[i] ?? 0)
    const local = GPS_EPOCH - LEAP_SECONDS + week * WEEK + seconds + zone

    return {
      hasClock: week > 0,
      hour: Math.floor(local / 3600) % 24,
      minute: Math.floor(local / 60) % 60,
    }
  }
}

export function readGps(log: LogSource) {
  const { gps } = log
  const clockAt = readClock(log)
  const status = seriesOf(gps, 'Status')
  const satellites = seriesOf(gps, 'NSats')
  const hdop = seriesOf(gps, 'HDop')
  const latitude = seriesOf(gps, 'Lat')
  const longitude = seriesOf(gps, 'Lng')

  return (time: number) => ({
    ...clockAt(time),
    satellites: valueAt(satellites, time, 0),
    gpsStatus: valueAt(status, time, GPS_STATUS.none),
    hdop: Math.round(valueAt(hdop, time, 99.99) * 100),
    latitude: valueAt(latitude, time, 0),
    longitude: valueAt(longitude, time, 0),
  })
}
