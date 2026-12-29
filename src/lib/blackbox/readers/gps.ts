import { bearing, distance, type Place } from '../../log/location'
import { readPositions } from '../../log/positions'
import { seriesOf, smoothAt, valueAt } from '../../log/series'
import type { Blackbox } from '../blackbox'

/** Reads where the aircraft and its home are. */
export function readGps({ gps, home }: Blackbox) {
  const latitude = seriesOf(gps, 'GPS_coord[0]')
  const longitude = seriesOf(gps, 'GPS_coord[1]')
  const homeLatitude = seriesOf(home, 'GPS_home[0]')
  const homeLongitude = seriesOf(home, 'GPS_home[1]')
  const satellites = seriesOf(gps, 'GPS_numSat')
  const altitude = seriesOf(gps, 'GPS_altitude')
  const speed = seriesOf(gps, 'GPS_speed')
  const course = seriesOf(gps, 'GPS_ground_course')

  const placeAt = (time: number): Place => ({
    latitude: smoothAt(latitude, time, 0),
    longitude: smoothAt(longitude, time, 0),
  })

  const homeAt = (time: number): Place => ({
    latitude: valueAt(homeLatitude, time, 0),
    longitude: valueAt(homeLongitude, time, 0),
  })

  return {
    hasGps: latitude.values.some((value) => value !== 0),
    placeAt,
    positions: readPositions(
      { table: gps, latitude: 'GPS_coord[0]', longitude: 'GPS_coord[1]' },
      { table: home, latitude: 'GPS_home[0]', longitude: 'GPS_home[1]' },
    ),
    /** Meters and centidegrees from north. Zeros while there is no home point. */
    homewardAt: (time: number) => {
      const place = placeAt(time)
      const homePlace = homeAt(time)
      const hasHome = homePlace.latitude !== 0 && place.latitude !== 0

      return {
        hasHome,
        distance: hasHome ? distance(place, homePlace) : 0,
        direction: hasHome ? bearing(place, homePlace) : 0,
      }
    },
    satellitesAt: (time: number) => valueAt(satellites, time, 0),
    /** In the units of the firmware. */
    altitudeAt: (time: number) => valueAt(altitude, time, 0),
    /** Centimeters per second. */
    speedAt: (time: number) => valueAt(speed, time, 0),
    /** Decidegrees from north. */
    courseAt: (time: number) => valueAt(course, time, 0),
  }
}

export type GpsReader = ReturnType<typeof readGps>
