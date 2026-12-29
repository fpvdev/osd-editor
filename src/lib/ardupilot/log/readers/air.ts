import type { LogTable } from '../../../log/series'
import { seriesOf, smoothAt, valueAt } from '../../../log/series'
import type { LogSource } from '../logSource'
import { instanceOf } from '../tables'

function readSensor(table: LogTable) {
  const health = seriesOf(table, 'H')
  const speed = seriesOf(table, 'Airspeed')

  return (time: number) => ({
    isHealthy: valueAt(health, time, 0) > 0,
    speed: smoothAt(speed, time, 0),
  })
}

function readAirspeed({ table }: LogSource) {
  const [sensor1, sensor2] = [0, 1].map((i) => instanceOf(table('ARSP'), i))
  const firstAt = readSensor(sensor1)
  const secondAt = readSensor(sensor2)
  const temperature = seriesOf(sensor1, 'Temp')
  const estimate = seriesOf(table('CTUN'), 'As')
  const estimateType = seriesOf(table('CTUN'), 'AsT')
  const hasEstimate = estimate.times.length > 0

  return (time: number) => {
    const first = firstAt(time)
    const second = secondAt(time)

    return {
      hasAirspeed: hasEstimate ? valueAt(estimateType, time, 1) > 0 : first.isHealthy,
      airspeed: hasEstimate ? smoothAt(estimate, time, 0) : first.speed,
      hasAirspeed1: first.isHealthy,
      airspeed1: first.speed,
      hasAirspeed2: second.isHealthy,
      airspeed2: second.speed,
      airspeedTemperature: valueAt(temperature, time, 0),
    }
  }
}

/** Whether the airspeed was measured or estimated at any time. */
export function hasAirspeed({ table }: LogSource) {
  const { AsT: estimates, As: hasEstimate } = table('CTUN').numbers
  const { H: health = [] } = instanceOf(table('ARSP'), 0).numbers

  return hasEstimate ? !estimates || estimates.some((type) => type > 0) : health.some(Boolean)
}

/** The airspeed, the wind and the barometers. */
export function readAir(log: LogSource) {
  const { table } = log
  const airspeedAt = readAirspeed(log)
  const wind = instanceOf(table('XKF2'), 0)
  const windNorth = seriesOf(wind, 'VWN')
  const windEast = seriesOf(wind, 'VWE')
  const [barometer1, barometer2] = [0, 1].map((i) => instanceOf(table('BARO'), i))
  const climbRate = seriesOf(barometer1, 'CRt')
  const temperature = seriesOf(barometer1, 'Temp')
  const temperature2 = seriesOf(barometer2, 'Temp')

  return (time: number) => ({
    ...airspeedAt(time),
    canStall: false,
    stallAirspeed: 0,
    windNorth: valueAt(windNorth, time, 0),
    windEast: valueAt(windEast, time, 0),
    windDown: 0,
    climbRate: smoothAt(climbRate, time, 0),
    temperature: valueAt(temperature, time, 0),
    temperature2: valueAt(temperature2, time, 0),
  })
}
