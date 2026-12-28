import type { Blackbox } from '../../blackbox/blackbox'
import type { FlightLog } from '../../log/flightLog'
import { seriesOf, smoothAt } from '../../log/series'

/** Reads what the pilot did. Null when the log does not have it. */
export function readSticks({ main }: Blackbox): FlightLog['sticksAt'] {
  const channels = [0, 1, 2, 3].map((i) => seriesOf(main, `rcData[${i}]`))

  if (channels.some(({ times }) => times.length === 0)) {
    return null
  }

  return (time) => {
    const [roll, pitch, yaw, throttle] = channels.map(
      (channel) => (smoothAt(channel, time, 1500) - 1500) / 500,
    )

    return { roll, pitch, yaw, throttle }
  }
}
