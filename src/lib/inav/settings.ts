export type Units = 'imperial' | 'metric' | 'metric-mph' | 'uk' | 'aviation'
export type SidebarScroll = 'none' | 'altitude' | 'speed' | 'home-distance'

/** The settings of INAV that change how the OSD looks. */
export interface Settings {
  units: Units
  rssiAlarm: number
  /** Minutes. */
  timeAlarm: number
  /** Meters. */
  altitudeAlarm: number
  negativeAltitudeAlarm: number
  distanceAlarm: number
  /** Amperes, zero for none. */
  currentAlarm: number
  gForceAlarm: number
  linkQualityAlarm: number
  signalToNoiseAlarm: number
  rssiDbmAlarm: number
  /** Decidegrees. */
  minTemperature: number
  maxTemperature: number
  maxEscTemperature: number
  /** From 1 to 8. */
  crosshair: number
  linkQualityFormat: 1 | 2 | 3
  voltageDecimals: number
  altitudeDigits: number
  distanceDigits: number
  coordinateDigits: number
  consumptionDigits: number
  rpmDigits: number
  /** Milliampere hours, zero when not set. */
  batteryCapacity: number
  /** Meters. */
  minReturnDistance: number
  isWindInMetersPerSecond: boolean
  hasHomingArrows: boolean
  hasHomePoint: boolean
  hudPeers: number
  hudWaypoints: number
  cameraWidth: number
  cameraHeight: number
  cameraTilt: number
  /** Degrees. */
  maxHorizonPitch: number
  /** Positive moves the horizon up. */
  horizonOffset: number
  leftSidebar: SidebarScroll
  rightSidebar: SidebarScroll
  hasSidebarArrows: boolean
  sidebarHeight: number
  switchNames: string[]
}

export const DEFAULT_SETTINGS: Settings = {
  units: 'metric',
  rssiAlarm: 20,
  timeAlarm: 10,
  altitudeAlarm: 100,
  negativeAltitudeAlarm: 5,
  distanceAlarm: 1000,
  currentAlarm: 0,
  gForceAlarm: 5,
  linkQualityAlarm: 70,
  signalToNoiseAlarm: 4,
  rssiDbmAlarm: 0,
  minTemperature: -200,
  maxTemperature: 600,
  maxEscTemperature: 900,
  crosshair: 1,
  linkQualityFormat: 1,
  voltageDecimals: 1,
  altitudeDigits: 3,
  distanceDigits: 3,
  coordinateDigits: 9,
  consumptionDigits: 4,
  rpmDigits: 3,
  batteryCapacity: 0,
  minReturnDistance: 5,
  isWindInMetersPerSecond: false,
  hasHomingArrows: false,
  hasHomePoint: false,
  hudPeers: 0,
  hudWaypoints: 0,
  cameraWidth: 135,
  cameraHeight: 85,
  cameraTilt: 0,
  maxHorizonPitch: 20,
  horizonOffset: 0,
  leftSidebar: 'none',
  rightSidebar: 'none',
  hasSidebarArrows: false,
  sidebarHeight: 3,
  switchNames: ['FLAP', 'GEAR', 'CAM', 'LIGT'],
}
