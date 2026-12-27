export type Units = 'imperial' | 'metric' | 'british'

export type TimerSource = 'on' | 'armed-total' | 'armed-last' | 'on-or-armed' | 'launch'
export type TimerPrecision = 'seconds' | 'hundredths' | 'tenths'

export interface Timer {
  source: TimerSource
  precision: TimerPrecision
  /** Minutes, zero for none. */
  alarm: number
}

/** The settings of Betaflight that change how the OSD looks. */
export interface Settings {
  units: Units
  altitudeAlarm: number
  capacityAlarm: number
  distanceAlarm: number
  linkQualityAlarm: number
  rssiAlarm: number
  rssiDbmAlarm: number
  /** Degrees Celsius, zero for none. */
  escTemperatureAlarm: number
  timers: [Timer, Timer]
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
  /** The character before the value of the auxiliary channel. */
  auxiliarySymbol: number
  /** Numbers of channels, counted from zero. Negative ones are not shown. */
  shownChannels: number[]
  /** Counted from one. */
  profile: number
  /** Empty when they have no names. */
  profileNames: { osd: string; pid: string; rate: string; battery: string }
}

export const DEFAULT_SETTINGS: Settings = {
  units: 'metric',
  altitudeAlarm: 100,
  capacityAlarm: 2200,
  distanceAlarm: 0,
  linkQualityAlarm: 80,
  rssiAlarm: 20,
  rssiDbmAlarm: -60,
  escTemperatureAlarm: 0,
  timers: [
    { source: 'on', precision: 'seconds', alarm: 10 },
    { source: 'armed-total', precision: 'seconds', alarm: 10 },
  ],
  batteryCapacity: 0,
  minCellVoltage: 330,
  maxCellVoltage: 430,
  maxHorizonPitch: 20,
  maxHorizonRoll: 40,
  isHorizonInverted: false,
  radioMode: 2,
  cameraFrame: { width: 24, height: 11 },
  hasPdop: false,
  auxiliarySymbol: 'A'.charCodeAt(0),
  shownChannels: [-1, -1, -1, -1],
  profile: 1,
  profileNames: { osd: '', pid: '', rate: '', battery: '' },
}
