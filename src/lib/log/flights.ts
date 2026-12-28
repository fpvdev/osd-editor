import { indexAt, valueAt, type Series } from './series'

/** Moments that can be recognized in a video. */
export interface Flight {
  armed: number
  takeoff: number | null
  /** The end of the log when the motors did not stop before it. */
  disarmed: number
}

/** The moments when a switch is turned. */
const turns = ({ times, values }: Series, state: number) =>
  times.filter((_, i) => values[i] === state && (values[i - 1] ?? 0) !== state)

const lengthOf = ({ armed, disarmed }: Flight) => disarmed - armed

/** Finds the flights by the switches that tell whether the aircraft is armed and flies. */
export function findFlights(armed: Series, flying: Series, start: number, end: number) {
  const stops = turns(armed, 0)
  const takeoffs = turns(flying, 1)

  const flights = turns(armed, 1).map((from): Flight => {
    const disarmed = stops.find((stop) => stop > from) ?? end
    const takeoff = takeoffs.find((time) => time >= from && time < disarmed) ?? null

    return { armed: from, takeoff, disarmed }
  })

  const [longest] = flights.toSorted((a, b) => lengthOf(b) - lengthOf(a))

  return {
    flights,
    /** When the longest time with the motors armed began. Cameras start to record then. */
    armedFrom: longest?.armed ?? start,
    isArmedAt: (time: number) => indexAt(armed.times, time) >= 0 && valueAt(armed, time, 0) > 0,
  }
}
