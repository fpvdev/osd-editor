export type Units = 'imperial' | 'metric' | 'british'

/** The settings of Betaflight that change how the OSD looks. */
export interface Settings {
  units: Units
  altitudeAlarm: number
  capacityAlarm: number
  distanceAlarm: number
  linkQualityAlarm: number
  rssiAlarm: number
  rssiDbmAlarm: number
  /** Minutes, zero for none. */
  timerAlarms: [number, number]
  /** Milliampere hours, zero when not set. */
  batteryCapacity: number
  /** Hundredths of a volt. */
  minCellVoltage: number
  maxCellVoltage: number
  /** Degrees. */
  maxHorizonPitch: number
  maxHorizonRoll: number
  isHorizonInverted: boolean
  radioMode: 1 | 2 | 3 | 4
  cameraFrame: { width: number; height: number }
  hasPdop: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  units: 'metric',
  altitudeAlarm: 100,
  capacityAlarm: 2200,
  distanceAlarm: 0,
  linkQualityAlarm: 80,
  rssiAlarm: 20,
  rssiDbmAlarm: -60,
  timerAlarms: [10, 10],
  batteryCapacity: 0,
  minCellVoltage: 330,
  maxCellVoltage: 430,
  maxHorizonPitch: 20,
  maxHorizonRoll: 40,
  isHorizonInverted: false,
  radioMode: 2,
  cameraFrame: { width: 24, height: 11 },
  hasPdop: false,
}
