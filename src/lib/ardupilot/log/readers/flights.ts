import type { LogSource } from '../logSource'
import { stateOf, switchSeries } from '../messages'
import { indexAt, joinSeries, seriesOf, valueAt, type Series } from '../series'

const EVENT = { armed: 10, disarmed: 11, landed: 18, notLanded: 28 }

/** Moments that can be recognized in a video. */
export interface Flight {
  armed: number
  takeoff: number | null
  /** The end of the log when the motors did not stop before it. */
  disarmed: number
}

/** Several records tell about arming, and each of them can be missing. */
function armedSeries({ table }: LogSource): Series {
  const arming = table('ARM')
  const events = table('EV')
  const status = table('STAT')
  const messages = table('MSG')

  const { ArmState: arm = [] } = arming.numbers
  const { Id: ids = [] } = events.numbers
  const { Armed: states = [] } = status.numbers
  const { Message: texts = [] } = messages.texts

  return joinSeries([
    switchSeries(
      arming.times,
      arm.map((state) => state !== 0),
    ),
    switchSeries(
      events.times,
      ids.map((id) => stateOf(id, EVENT.armed, EVENT.disarmed)),
    ),
    switchSeries(
      status.times,
      states.map((state) => state !== 0),
    ),
    switchSeries(
      messages.times,
      texts.map((text) => stateOf(text, 'Throttle armed', 'Throttle disarmed')),
    ),
  ])
}

/** Only planes write whether they fly, and others write when they take off and land. */
function flyingSeries({ table }: LogSource): Series {
  const flying = seriesOf(table('STAT'), 'isFlying')
  const events = table('EV')
  const { Id: ids = [] } = events.numbers

  return flying.times.length > 0
    ? flying
    : switchSeries(
        events.times,
        ids.map((id) => stateOf(id, EVENT.notLanded, EVENT.landed)),
      )
}

/** Whole seconds in the air. ArduPilot drops the rest of a second at every landing. */
function secondsInAir({ times, values }: Series, time: number) {
  let total = 0
  let takeoff: number | null = null

  for (let i = 0; i < times.length && times[i] <= time; i++) {
    if (values[i] && takeoff === null) {
      takeoff = times[i]
    } else if (!values[i] && takeoff !== null) {
      total += Math.floor(times[i] - takeoff)
      takeoff = null
    }
  }

  return total + (takeoff === null ? 0 : Math.floor(time - takeoff))
}

/** The moments when a switch is turned. */
const turns = ({ times, values }: Series, state: number) =>
  times.filter((_, i) => values[i] === state && (values[i - 1] ?? 0) !== state)

function findFlights(armed: Series, flying: Series, end: number): Flight[] {
  const stops = turns(armed, 0)
  const takeoffs = turns(flying, 1)

  return turns(armed, 1).map((start) => {
    const disarmed = stops.find((stop) => stop > start) ?? end
    const takeoff = takeoffs.find((time) => time >= start && time < disarmed) ?? null

    return { armed: start, takeoff, disarmed }
  })
}

const lengthOf = ({ armed, disarmed }: Flight) => disarmed - armed

/** When the aircraft was armed and in the air. */
export function readFlights(log: LogSource) {
  const armed = armedSeries(log)
  const flying = flyingSeries(log)
  const flights = findFlights(armed, flying, log.end)
  const [longest] = flights.toSorted((a, b) => lengthOf(b) - lengthOf(a))

  return {
    flights,
    armedFrom: longest?.armed ?? log.start,
    isArmedAt: (time: number) => indexAt(armed.times, time) >= 0 && valueAt(armed, time, 0) > 0,
    flightTimeAt: (time: number) => secondsInAir(flying, time),
  }
}
