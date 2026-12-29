import { bearing, distance } from '../../../log/location'
import { readPositions } from '../../../log/positions'
import { filterTable, seriesOf, smoothAngleAt, smoothAt, valueAt } from '../../../log/series'
import type { LogSource } from '../logSource'
import { instanceOf } from '../tables'

const RADIANS = Math.PI / 180

const HOME = 1

/** An option of planes to show the pitch without PTCH_TRIM_DEG. */
const KEEPS_PITCH = 1 << 9

/** The angles of the aircraft, in radians. */
export function readAttitude({ table, params, setting, isPlane }: LogSource) {
  const roll = seriesOf(table('ATT'), 'Roll')
  const pitch = seriesOf(table('ATT'), 'Pitch')
  const yaw = seriesOf(table('ATT'), 'Yaw')
  const keepsPitch = !isPlane || (setting('FLIGHT_OPTIONS') & KEEPS_PITCH) !== 0
  const trim = params.get('PTCH_TRIM_DEG') ?? setting('TRIM_PITCH_CD') / 100
  const shownTrim = keepsPitch ? 0 : trim

  return {
    rollAt: (time: number) => smoothAngleAt(roll, time) * RADIANS,
    pitchAt: (time: number) => (smoothAngleAt(pitch, time) - shownTrim) * RADIANS,
    yawAt: (time: number) => smoothAngleAt(yaw, time) * RADIANS,
  }
}

/** The log also has the origin of the filter among the homes. */
function homeTable({ table }: LogSource) {
  const origins = table('ORGN')

  return filterTable(origins, (i) => origins.numbers.Type[i] === HOME)
}

export const readPlaces = (log: LogSource) =>
  readPositions(
    { table: log.table('POS'), latitude: 'Lat', longitude: 'Lng' },
    { table: homeTable(log), latitude: 'Lat', longitude: 'Lng' },
  )

/** Where the aircraft is from its home. */
export function readPosition(log: LogSource) {
  const position = log.table('POS')
  const latitude = seriesOf(position, 'Lat')
  const longitude = seriesOf(position, 'Lng')
  const altitude = seriesOf(position, 'RelHomeAlt')

  const home = homeTable(log)
  const homeLatitude = seriesOf(home, 'Lat')
  const homeLongitude = seriesOf(home, 'Lng')
  const hasHome = homeLatitude.times.length > 0 && latitude.times.length > 0

  return (time: number) => {
    const place = {
      latitude: smoothAt(latitude, time, 0),
      longitude: smoothAt(longitude, time, 0),
    }

    const homePlace = {
      latitude: valueAt(homeLatitude, time, 0),
      longitude: valueAt(homeLongitude, time, 0),
    }

    return {
      altitude: smoothAt(altitude, time, 0),
      hasHome,
      homeDistance: hasHome ? distance(place, homePlace) : 0,
      homeBearing: hasHome ? bearing(place, homePlace) : 0,
    }
  }
}

/** The velocity over the ground. The GPS tells it when there is no filter in the log. */
export function readVelocity({ table, gps }: LogSource) {
  const filter = instanceOf(table('XKF1'), 0)
  const north = seriesOf(filter, 'VN')
  const east = seriesOf(filter, 'VE')
  const down = seriesOf(filter, 'VD')

  const gpsSpeed = seriesOf(gps, 'Spd')
  const gpsCourse = seriesOf(gps, 'GCrs')
  const gpsDown = seriesOf(gps, 'VZ')

  if (north.times.length > 0) {
    return (time: number) => ({
      hasVelocity: true,
      velocityNorth: smoothAt(north, time, 0),
      velocityEast: smoothAt(east, time, 0),
      velocityDown: smoothAt(down, time, 0),
    })
  }

  return (time: number) => {
    const speed = smoothAt(gpsSpeed, time, 0)
    const course = smoothAngleAt(gpsCourse, time) * RADIANS

    return {
      hasVelocity: gpsSpeed.times.length > 0,
      velocityNorth: speed * Math.cos(course),
      velocityEast: speed * Math.sin(course),
      velocityDown: smoothAt(gpsDown, time, 0),
    }
  }
}
