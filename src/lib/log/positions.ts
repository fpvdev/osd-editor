import type { Place } from './location'
import { filterTable, seriesOf, smoothAt, valueAt, type LogTable } from './series'

/** Where the aircraft and its home were. */
export interface Positions {
  /** Of the records with a known place. */
  times: number[]
  placeAt: (time: number) => Place
  /** Null when there was no home. */
  homeAt: (time: number) => Place | null
}

interface PlaceTable {
  table: LogTable
  /** The columns, in 1e-7 degrees. */
  latitude: string
  longitude: string
}

/** Zeros are written while the place is not known. */
function readPlaces({ table, latitude, longitude }: PlaceTable) {
  const { [latitude]: north = [], [longitude]: east = [] } = table.numbers
  const known = filterTable(table, (i) => Boolean(north[i] || east[i]))

  return { latitude: seriesOf(known, latitude), longitude: seriesOf(known, longitude) }
}

/** Null when the log has no places. */
export function readPositions(aircraft: PlaceTable, home: PlaceTable): Positions | null {
  const places = readPlaces(aircraft)
  const homes = readPlaces(home)
  const { times } = places.latitude

  if (times.length === 0) {
    return null
  }

  return {
    times,
    placeAt: (time) => ({
      latitude: smoothAt(places.latitude, time, 0),
      longitude: smoothAt(places.longitude, time, 0),
    }),
    homeAt: (time) =>
      homes.latitude.times.length > 0
        ? {
            latitude: valueAt(homes.latitude, time, 0),
            longitude: valueAt(homes.longitude, time, 0),
          }
        : null,
  }
}
