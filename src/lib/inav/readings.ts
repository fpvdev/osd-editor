/** Another aircraft that shares its position by radio. */
export interface Peer {
  /** Meters. */
  distance: number
  altitude: number
  /** Degrees from north. */
  direction: number
  heading: number
  /** From 0 to 4. */
  signal: number
}

/** Everything the OSD of INAV shows, in the units that INAV uses. */
export interface Readings {
  /** Milliseconds since the start. */
  time: number
  /** Decidegrees. Positive to the right, with the nose down and clockwise from north. */
  roll: number
  pitch: number
  yaw: number
  /** Centidegrees from north. */
  course: number
  hasHeading: boolean
  isAirplane: boolean
  /** Centimeters and centimeters per second. */
  altitude: number
  altitudeAboveSea: number
  verticalSpeed: number
  groundSpeed: number
  maxGroundSpeed: number
  minGroundSpeed: number
  hasAirspeed: boolean
  airspeed: number
  maxAirspeed: number
  max3dSpeed: number
  rangefinder: number
  /** Hundredths. */
  gForce: number
  gForceAxes: [number, number, number]
  hasFix: boolean
  hasHome: boolean
  satellites: number
  /** Hundredths. */
  hdop: number
  /** Ten millionths of a degree. */
  latitude: number
  longitude: number
  /** Meters. */
  homeDistance: number
  /** Degrees from north. */
  homeDirection: number
  takeoffHeading: number
  /** Centimeters. */
  travelled: number
  /** Meters, of all flights before this one. */
  totalDistance: number
  battery: 'ok' | 'warning' | 'critical'
  isBatteryFullAtStart: boolean
  /** Hundredths of a volt and an ampere. */
  voltage: number
  restingVoltage: number
  cellVoltage: number
  restingCellVoltage: number
  current: number
  /** Milliampere hours. */
  consumed: number
  remaining: number
  /** Milliwatt hours. */
  consumedEnergy: number
  /** Milliampere hours and milliwatt hours for a kilometer. */
  efficiency: { charge: number; energy: number }
  percent: number
  milliohms: number
  /** Percent. */
  rssi: number
  rssiDbm: number
  antenna: number
  signalToNoise: number
  linkQuality: number
  downlinkQuality: number
  radioRate: number
  radioBand: string
  radioMode: string
  /** Milliwatts. */
  radioPower: number
  downlinkPower: number
  /** Percent of the range of the motors, and what THROTTLE_POS shows. */
  throttle: number
  shownThrottle: number
  isThrottleAutomatic: boolean
  escRpm: number
  /** Decidegrees. */
  escTemperature: number
  imuTemperature: number
  barometerTemperature: number
  isArmed: boolean
  mode: string
  message: { text: string; isBlinking?: boolean } | null
  mission: string
  /** Seconds. */
  onTime: number
  flightTime: number
  remainingFlightTime: number
  glideTime: number
  /** Meters. */
  remainingDistance: number
  /** Null when not gliding. */
  glideslope: number | null
  date: Date
  /** Degrees. Null outside of course hold. */
  courseHold: { error: number; adjustment: number } | null
  /** Centimeters. Null without a mission. */
  crossTrack: number | null
  isAltitudeAdjusted: boolean
  hasWind: boolean
  /** Centimeters per second. The direction is in degrees from north. */
  wind: { speed: number; direction: number; vertical: number }
  vtx: { band: string; channel: string; power: string }
  /** Microseconds. */
  switches: number[]
  /** Degrees. */
  panOffset: number
  profile: number
  logNumber: number
  craftName: string
  pilotName: string
  planes: number
  plane: {
    /** Centimeters. */
    distance: number
    verticalDistance: number
    /** Degrees from north. */
    direction: number
    heading: number
    /** Centimeters per second. */
    speed: number
    kind: string
  } | null
  peers: Peer[]
  /** INAV reads the altitude of the waypoint after this one. */
  waypoints: { number: number; distance: number; altitude: number; direction: number }[]
  /** The nearest geozone. Centimeters and degrees from north. */
  fence: { distance: number; verticalDistance: number; direction: number } | null
  /** Decidegrees. */
  temperatures: number[]
  /** Seconds that the current can stay over its limit. */
  burstTime: number
  /** The global variables and logic conditions that the user has programmed. */
  variables: number[]
  conditions: number[]
}
