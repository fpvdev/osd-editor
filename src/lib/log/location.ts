/** Distances and bearings as Location.cpp of ArduPilot counts them. INAV and Betaflight differ little. */

const METERS_PER_UNIT = 0.011131884502145034
const RADIANS_PER_UNIT = Math.PI / 180 / 1e7
const HALF_TURN = 180e7

/** 1e-7 degrees. */
export interface Place {
  latitude: number
  longitude: number
}

function offset(from: Place, to: Place) {
  const change = to.longitude - from.longitude
  const middle = (from.latitude + to.latitude) / 2

  return {
    north: to.latitude - from.latitude,
    east: change - 2 * HALF_TURN * Math.round(change / (2 * HALF_TURN)),
    scale: Math.max(0.01, Math.cos(middle * RADIANS_PER_UNIT)),
  }
}

export interface Meters {
  north: number
  east: number
}

export function metersBetween(from: Place, to: Place): Meters {
  const { north, east, scale } = offset(from, to)

  return { north: north * METERS_PER_UNIT, east: east * scale * METERS_PER_UNIT }
}

export function placeFrom(start: Place, { north, east }: Meters): Place {
  const scale = Math.cos(start.latitude * RADIANS_PER_UNIT)

  return {
    latitude: start.latitude + north / METERS_PER_UNIT,
    longitude: start.longitude + east / scale / METERS_PER_UNIT,
  }
}

export function distance(from: Place, to: Place) {
  const { north, east } = metersBetween(from, to)

  return Math.hypot(north, east)
}

/** Centidegrees. */
export function bearing(from: Place, to: Place) {
  const { north, east, scale } = offset(from, to)
  const degrees = 90 + (Math.atan2(-north / scale, east) * 180) / Math.PI

  return Math.round((degrees < 0 ? degrees + 360 : degrees) * 100)
}
