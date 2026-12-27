/** How far something is to the east and to the north of the home point. */
export type MapPoint = [east: number, north: number]

export interface FlightMap {
  /** Centimeters. */
  aircraft: MapPoint
  waypoints: MapPoint[]
  /** Meters, from the oldest point to the newest one. */
  trail: MapPoint[]
  /** The next waypoint blinks. */
  hiddenWaypoint: number | null
  /** It is shown for a moment after the map changes its scale. */
  isScaleShown: boolean
}

/** Everything the OSD of Betaflight shows, in the units that Betaflight uses. */
export interface Readings {
  /** Decidegrees. Positive to the right, with the nose down and clockwise from north. */
  roll: number
  pitch: number
  yaw: number
  gForce: number
  /** Centimeters and centimeters per second. */
  altitude: number
  altitudeAboveSea: number
  verticalSpeed: number
  hasAltitude: boolean
  groundSpeed: number
  hasAirspeed: boolean
  airspeed: number
  hasFix: boolean
  hadFix: boolean
  hasHome: boolean
  satellites: number
  /** Hundredths. */
  pdop: number
  /** Ten millionths of a degree. */
  latitude: number
  longitude: number
  /** Meters. */
  homeDistance: number
  /** Decidegrees from north. */
  homeDirection: number
  /** Centimeters. */
  flownDistance: number
  battery: 'ok' | 'warning' | 'critical'
  /** Hundredths of a volt and an ampere. */
  voltage: number
  cellVoltage: number
  current: number
  /** Milliampere hours. */
  consumed: number
  wattHours: number
  /** Percent. */
  rssi: number
  rssiDbm: number
  /** Null with only one. */
  antenna: number | null
  signalToNoise: number
  linkQuality: number
  radioMode: number
  /** Milliwatts. */
  radioPower: number
  /** Percent. */
  throttle: number
  /** From -1 to 1. */
  sticks: { roll: number; pitch: number; yaw: number; throttle: number }
  auxiliary: number
  /** From 0 to 1. */
  motors: number[]
  motorSpeeds: number[]
  escTemperature: number
  coreTemperature: number
  isArmed: boolean
  isReady: boolean
  isAntiGravityActive: boolean
  isPositionHoldReady: boolean
  isUpsideDownOnGround: boolean
  mode: string
  warning: { text: string; severity: 'normal' | 'info' | 'warning' | 'critical' } | null
  /** Seconds. */
  onTime: number
  flightTime: number
  /** Since the last arming. */
  armedTime: number
  launchTime: number
  date: Date
  /** Milliseconds. */
  lapTimes: { current: number; previous: number; bestThree: number }
  /** Null when nothing is recorded. */
  logNumber: number | null
  flightCount: number
  craftName: string
  pilotName: string
  vtx: { band: string; channel: string; power: string }
  adjustment: { name: string; value: number } | null
  lidarDistance: number
  map: FlightMap
  waypoint: {
    number: number
    count: number
    latitude: number
    longitude: number
    /** Centimeters. */
    altitude: number
    /** Meters. */
    distance: number
    /** Decidegrees from north. */
    direction: number
    seconds: number
  } | null
}
