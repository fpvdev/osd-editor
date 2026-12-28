import type { FlightLog } from '../../../log/flightLog'
import { seriesOf, smoothAt } from '../../../log/series'
import type { LogSource } from '../logSource'

/** Reads what the pilot did. Null when the log does not have it. */
export function readSticks({ table, params, setting }: LogSource): FlightLog['sticksAt'] {
  const records = table('RCIN')

  if (records.times.length === 0) {
    return null
  }

  const readAxis = (name: string, usualChannel: number) => {
    const channel = setting(`RCMAP_${name}`) || usualChannel
    const series = seriesOf(records, `C${channel}`)
    const low = params.get(`RC${channel}_MIN`) ?? 1000
    const high = params.get(`RC${channel}_MAX`) ?? 2000
    const middle = (low + high) / 2
    const center = name === 'THROTTLE' ? middle : (params.get(`RC${channel}_TRIM`) ?? middle)
    const direction = setting(`RC${channel}_REVERSED`) === 1 ? -1 : 1

    return (time: number) => {
      const moved = smoothAt(series, time, center) - center

      return (direction * moved) / (moved < 0 ? center - low : high - center)
    }
  }

  const rollAt = readAxis('ROLL', 1)
  const pitchAt = readAxis('PITCH', 2)
  const throttleAt = readAxis('THROTTLE', 3)
  const yawAt = readAxis('YAW', 4)

  return (time) => ({
    roll: rollAt(time),
    // The channel becomes smaller when the stick goes up.
    pitch: -pitchAt(time),
    yaw: yawAt(time),
    throttle: throttleAt(time),
  })
}
