import type { FlightLog } from '../../log/flightLog'
import { seriesOf, smoothAt } from '../../log/series'
import type { Blackbox, Session } from '../blackbox'
import { sessionFinder } from '../sessions'

const RADIANS = Math.PI / 180

/** Radians per second in a unit of the log. Betaflight can write tenths of a degree. */
export const gyroScaleOf = ({ settings }: Session) =>
  RADIANS / (settings.get('blackbox_high_resolution') === '1' ? 10 : 1)

/** Reads how fast the aircraft turns. Null when the log does not have it. */
export function readGyro(log: Blackbox): FlightLog['gyro'] {
  const { main, sessions } = log
  const roll = seriesOf(main, 'gyroADC[0]')
  const yaw = seriesOf(main, 'gyroADC[2]')
  const scales = sessions.map(gyroScaleOf)
  const findSession = sessionFinder(log)

  if (roll.times.length === 0 || yaw.times.length === 0) {
    return null
  }

  return {
    rollAt: (time) => smoothAt(roll, time, 0) * scales[findSession(time)],
    yawAt: (time) => smoothAt(yaw, time, 0) * scales[findSession(time)],
  }
}
