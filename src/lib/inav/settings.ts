export type Units = 'imperial' | 'metric' | 'metric-mph' | 'uk' | 'aviation'
export type SidebarScroll = 'none' | 'altitude' | 'speed' | 'home-distance'

/** Decidegrees. */
interface TemperatureRange {
  min: number
  max: number
}

export interface TemperatureSensor extends TemperatureRange {
  /** Counted from one, zero for the label. */
  symbol: number
  label: string
}

interface CustomPart {
  type: number
  value: number
}

export interface CustomElement {
  parts: CustomPart[]
  visibility: CustomPart
  text: string
}

/** The settings of INAV that change how the OSD looks. */
export interface Settings {
  units: Units
  /** The fonts of DJI have some of the symbols, and the font of Betaflight even less. */
  symbols: 'inav' | 'dji' | 'betaflight'
  /** Shows a question mark for every symbol that the font of Betaflight does not have. */
  hasMissingMarks: boolean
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
  minAxisGForce: number
  maxAxisGForce: number
  /** Centimeters per second, zero for none. */
  minAirspeed: number
  maxAirspeed: number
  linkQualityAlarm: number
  signalToNoiseAlarm: number
  rssiDbmAlarm: number
  temperature: TemperatureRange
  barometerTemperature: TemperatureRange
  escTemperature: TemperatureRange
  /** From 1 to 8. */
  crosshair: number
  linkQualityFormat: 1 | 2 | 3
  voltageDecimals: number
  altitudeDigits: number
  distanceDigits: number
  coordinateDigits: number
  consumptionDigits: number
  rpmDigits: number
  plusCodeDigits: number
  /** How many digits are left out. */
  plusCodeStart: number
  /** Milliampere hours, zero when not set. */
  batteryCapacity: number
  /** Meters. */
  minReturnDistance: number
  isWindInMetersPerSecond: boolean
  hasHomingArrows: boolean
  hasHomePoint: boolean
  hudPeers: number
  hudWaypoints: number
  /** Meters. */
  hudPeerMin: number
  hudPeerMax: number
  hudMarginX: number
  hudMarginY: number
  /** Meters. */
  planeWarning: number
  planeAlert: number
  hasPlaneDetails: boolean
  cameraWidth: number
  cameraHeight: number
  cameraTilt: number
  /** Degrees. */
  maxHorizonPitch: number
  /** Positive moves the horizon up. */
  horizonOffset: number
  isRollReversed: boolean
  isTiltCompensated: boolean
  leftSidebar: SidebarScroll
  rightSidebar: SidebarScroll
  hasSidebarArrows: boolean
  sidebarHeight: number
  sidebarOffset: number
  switchNames: string[]
  hasSwitchesFirst: boolean
  hasPanDegrees: boolean
  /** Tenths of an ampere, zero for none. */
  currentLimit: number
  /** Tenths of a watt, zero for none. */
  powerLimit: number
  temperatureSensors: TemperatureSensor[]
  isTemperatureAlignedRight: boolean
  customElements: CustomElement[]
}

const TEMPERATURE_SENSORS = 8

export const NO_SENSOR: TemperatureSensor = { symbol: 0, label: '', min: -200, max: 600 }

export const DEFAULT_SETTINGS: Settings = {
  units: 'metric',
  symbols: 'inav',
  hasMissingMarks: true,
  rssiAlarm: 20,
  timeAlarm: 10,
  altitudeAlarm: 100,
  negativeAltitudeAlarm: 5,
  distanceAlarm: 1000,
  currentAlarm: 0,
  gForceAlarm: 5,
  minAxisGForce: -5,
  maxAxisGForce: 5,
  minAirspeed: 0,
  maxAirspeed: 0,
  linkQualityAlarm: 70,
  signalToNoiseAlarm: 4,
  rssiDbmAlarm: 0,
  temperature: { min: -200, max: 600 },
  barometerTemperature: { min: -200, max: 600 },
  escTemperature: { min: -200, max: 900 },
  crosshair: 1,
  linkQualityFormat: 1,
  voltageDecimals: 1,
  altitudeDigits: 3,
  distanceDigits: 3,
  coordinateDigits: 9,
  consumptionDigits: 4,
  rpmDigits: 3,
  plusCodeDigits: 11,
  plusCodeStart: 0,
  batteryCapacity: 0,
  minReturnDistance: 5,
  isWindInMetersPerSecond: false,
  hasHomingArrows: false,
  hasHomePoint: false,
  hudPeers: 0,
  hudWaypoints: 0,
  hudPeerMin: 3,
  hudPeerMax: 4000,
  hudMarginX: 3,
  hudMarginY: 3,
  planeWarning: 20000,
  planeAlert: 3000,
  hasPlaneDetails: false,
  cameraWidth: 135,
  cameraHeight: 85,
  cameraTilt: 0,
  maxHorizonPitch: 20,
  horizonOffset: 0,
  isRollReversed: false,
  isTiltCompensated: false,
  leftSidebar: 'none',
  rightSidebar: 'none',
  hasSidebarArrows: false,
  sidebarHeight: 3,
  sidebarOffset: 0,
  switchNames: ['FLAP', 'GEAR', 'CAM', 'LIGT'],
  hasSwitchesFirst: false,
  hasPanDegrees: false,
  currentLimit: 0,
  powerLimit: 0,
  temperatureSensors: Array.from({ length: TEMPERATURE_SENSORS }, () => NO_SENSOR),
  isTemperatureAlignedRight: false,
  customElements: [],
}
