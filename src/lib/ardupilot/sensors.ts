export const GPS_STATUS = { none: 0, noFix: 1, fix2d: 2, fix3d: 3 }

/** What the flight controller knows. Angles are in radians, the rest in SI units if not noted. */
export interface Sensors {
  roll: number
  /** Positive with the nose up. */
  pitch: number
  yaw: number
  /** Above home. Altitudes that must not be shown are NaN. */
  altitude: number
  hasVelocity: boolean
  velocityNorth: number
  velocityEast: number
  velocityDown: number
  /** From the barometer, used without `hasVelocity`. */
  climbRate: number
  hasHome: boolean
  homeDistance: number
  /** Centidegrees. */
  homeBearing: number
  hasAirspeed: boolean
  airspeed: number
  hasAirspeed1: boolean
  airspeed1: number
  hasAirspeed2: boolean
  airspeed2: number
  canStall: boolean
  stallAirspeed: number
  /** Direction the wind blows to. */
  windNorth: number
  windEast: number
  windDown: number
  voltage: number
  voltage2: number
  restingVoltage: number
  hasPercent: boolean
  percent: number
  hasCurrent: boolean
  current: number
  current2: number
  hasConsumed: boolean
  /** mAh. */
  consumed: number
  consumed2: number
  /** From 0 to 1. */
  rssi: number
  /** Percent, negative when unknown. */
  linkQuality: number
  satellites: number
  gpsStatus: number
  /** Hundredths. */
  hdop: number
  /** 1e-7 degrees. */
  latitude: number
  longitude: number
  waypointNumber: number
  waypointDistance: number
  /** Centidegrees. */
  waypointBearing: number
  crosstrack: number
  flightTime: number
  throttle: number
  hasRpm: boolean
  rpm: number
  hasEsc: boolean
  /** Hundredths of a degree Celsius. */
  escTemperature: number
  escRpm: number
  escCurrent: number
  maxSpeed: number
  maxCurrent: number
  maxAltitude: number
  maxDistance: number
  /** Flown so far. */
  distance: number
  temperature: number
  temperature2: number
  airspeedTemperature: number
  hasClock: boolean
  hour: number
  minute: number
  /** mW. */
  vtxPower: number
  isVtxInPit: boolean
  isVtxReady: boolean
  hasTerrain: boolean
  terrainAltitude: number
  isFenceEnabled: boolean
  isFenceBreached: boolean
  hasRangefinder: boolean
  rangefinder: number
  hasFlap: boolean
  /** Percent. */
  flap: number
  isArmed: boolean
  mode: string
  message: string
  /** Milliseconds since the message came. */
  messageAge: number
  callsign: string
  /** mW, zero or less when unknown. */
  radioPower: number
  /** Without the minus, negative when unknown. */
  radioRssi: number
  /** -128 when unknown. */
  radioSnr: number
  radioAntenna: number
  radioQuality: number
  radioMode: number
}
