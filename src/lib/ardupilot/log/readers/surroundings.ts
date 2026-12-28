import { filterTable, indexAt, seriesOf, smoothAt, valueAt } from '../../../log/series'
import type { LogSource } from '../logSource'

const FACING_DOWN = 25
const RANGE_IS_GOOD = 4
const TERRAIN_IS_KNOWN = 2
const FENCE_ERRORS = 9

/** The ground under the aircraft and the fence around it. */
export function readSurroundings({ table, setting }: LogSource) {
  const terrainStatus = seriesOf(table('TERR'), 'Status')
  const terrainAltitude = seriesOf(table('TERR'), 'CHeight')

  const ranges = table('RFND')
  const range = filterTable(ranges, (i) => ranges.numbers.Orient?.[i] === FACING_DOWN)
  const rangeStatus = seriesOf(range, 'Stat')
  const rangeDistance = seriesOf(range, 'Dist')

  const errors = table('ERR')
  const fence = filterTable(errors, (i) => errors.numbers.Subsys[i] === FENCE_ERRORS)
  const fenceCode = seriesOf(fence, 'ECode')

  return (time: number) => ({
    hasTerrain: valueAt(terrainStatus, time, 0) === TERRAIN_IS_KNOWN,
    terrainAltitude: smoothAt(terrainAltitude, time, 0),
    isFenceEnabled: setting('FENCE_ENABLE') !== 0,
    isFenceBreached: indexAt(fence.times, time) >= 0 && valueAt(fenceCode, time, 0) !== 0,
    hasRangefinder: valueAt(rangeStatus, time, 0) === RANGE_IS_GOOD,
    rangefinder: valueAt(rangeDistance, time, 0),
  })
}
