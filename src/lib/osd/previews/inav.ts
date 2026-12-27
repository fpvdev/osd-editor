import type { ElementId } from '../../inav/elements'
import { joinDecimals } from '../../inav/format'
import { createScene } from '../../inav/scene'
import { DEFAULT_SETTINGS, type Settings } from '../../inav/settings'
import { HD_53 } from '../display'

import {
  characterSet,
  list,
  picture,
  placeElements,
  SAMPLE_TEXT,
  stillScene,
  symbolRows,
  type Places,
  type Preview,
} from './parts'

const FLIGHT: Places<ElementId> = {
  CROSSHAIRS: [0, 0],
  ARTIFICIAL_HORIZON: [0, 0],
  HORIZON_SIDEBARS: [0, 0],
  HEADING_GRAPH: [22, 1],
  HEADING: [24, 2],
  HOME_DIR: [26, 3],
  LQ_UPLINK: [1, 1],
  RSSI_DBM: [1, 2],
  SNR_DB: [1, 3],
  TX_POWER_UPLINK: [1, 4],
  GPS_SATS: [48, 1],
  HOME_DIST: [47, 2],
  TRIP_DIST: [47, 3],
  GPS_LAT: [42, 4],
  GPS_LON: [42, 5],
  GPS_SPEED: [13, 10],
  AIR_SPEED: [12, 11],
  ALTITUDE: [35, 10],
  VERTICAL_SPEED_INDICATOR: [36, 11],
  VARIO: [41, 8],
  MESSAGES: [12, 15],
  ESC_TEMPERATURE: [1, 14],
  ATTITUDE_ROLL: [1, 15],
  ATTITUDE_PITCH: [1, 16],
  GFORCE: [1, 17],
  MAIN_BATT_VOLTAGE: [1, 18],
  CURRENT_DRAW: [9, 18],
  MAH_DRAWN: [15, 18],
  POWER: [22, 18],
  EFFICIENCY_MAH_PER_KM: [28, 18],
  WIND_SPEED_HORIZONTAL: [46, 14],
  FLYMODE: [48, 15],
  THROTTLE_POS: [47, 16],
  RTC_TIME: [43, 17],
  FLYTIME: [46, 18],
}

const NAVIGATION: Places<ElementId> = {
  MAP_NORTH: [0, 0],
  MAP_SCALE: [24, 1],
  MAP_REFERENCE: [30, 1],
  AZIMUTH: [1, 1],
  GROUND_COURSE: [1, 2],
  HOME_HEADING_ERROR: [1, 3],
  GPS_HDOP: [1, 4],
  CROSS_TRACK_ERROR: [1, 5],
  RANGEFINDER: [1, 6],
  NAV_MIN_GROUND_SPEED: [1, 7],
  GPS_MAX_SPEED: [1, 8],
  WIND_SPEED_VERTICAL: [1, 9],
  GLIDESLOPE: [1, 11],
  GLIDE_TIME_REMAINING: [1, 12],
  GLIDE_RANGE: [1, 13],
  REMAINING_FLIGHT_TIME_BEFORE_RTH: [1, 15],
  REMAINING_DISTANCE_BEFORE_RTH: [1, 16],
  ODOMETER: [1, 17],
  ONTIME: [1, 18],
  RSSI_VALUE: [43, 1],
  LQ_DOWNLINK: [43, 2],
  RX_BAND: [43, 3],
  RX_MODE: [43, 4],
  RX_POWER_DOWNLINK: [43, 5],
  VTX_POWER: [43, 6],
  BLACKBOX: [43, 8],
  ACTIVE_PROFILE: [43, 9],
  ADSB_INFO: [43, 10],
  SWITCH_INDICATOR_0: [43, 12],
  SWITCH_INDICATOR_1: [43, 13],
  SWITCH_INDICATOR_2: [43, 14],
  PAN_SERVO_CENTRED: [43, 16],
  THROTTLE_GAUGE: [50, 13],
  ADSB_WARNING: [21, 18],
}

const POWER: Places<ElementId> = {
  MAIN_BATT_CELL_VOLTAGE: [2, 1],
  WH_DRAWN: [2, 2],
  POWER: [2, 3],
  EFFICIENCY_MAH_PER_KM: [2, 4],
  EFFICIENCY_WH_PER_KM: [2, 5],
  CLIMB_EFFICIENCY: [2, 6],
  POWER_SUPPLY_IMPEDANCE: [2, 7],
  BATTERY_REMAINING_PERCENT: [2, 8],
  ESC_RPM: [2, 9],
  GPS_SPEED: [22, 1],
  '3D_SPEED': [22, 2],
  AIR_MAX_SPEED: [21, 3],
  VERTICAL_SPEED_INDICATOR: [22, 4],
  ALTITUDE: [21, 5],
  ALTITUDE_MSL: [21, 6],
  HOME_DIST: [21, 7],
  TRIP_DIST: [21, 8],
  ODOMETER: [21, 9],
  GFORCE_X: [42, 1],
  GFORCE_Y: [42, 2],
  GFORCE_Z: [42, 3],
  BARO_TEMPERATURE: [42, 5],
  IMU_TEMPERATURE: [42, 6],
  ESC_TEMPERATURE: [42, 7],
}

const HUD: Places<ElementId> = {
  CROSSHAIRS: [0, 0],
  ARTIFICIAL_HORIZON: [0, 0],
  HORIZON_SIDEBARS: [0, 0],
  HEADING_GRAPH: [22, 1],
  FORMATION_FLIGHT: [2, 1],
  GPS_SPEED: [13, 10],
  ALTITUDE: [35, 10],
  PILOT_LOGO: [48, 1],
  MAIN_BATT_VOLTAGE: [1, 18],
  FLYTIME: [46, 18],
}

const HUD_SETTINGS: Partial<Settings> = {
  crosshair: 3,
  hasHomingArrows: true,
  hasHomePoint: true,
  hudPeers: 2,
  hudWaypoints: 3,
  leftSidebar: 'speed',
  rightSidebar: 'altitude',
  hasSidebarArrows: true,
}

/** Symbols of rare settings, and those that INAV has but never shows. */
const OTHER_SYMBOLS = `
  TELEMETRY_0 TELEMETRY_1 HOME_NEAR MAH_NM_0 MAH_NM_1 WH_KM WH_NM KILOWATT FT ALT_KM DIST_NM NM
  3D_KMH 3D_KT 100FTM KT THR ON_H FLY_H TEMP TEMP_SENSOR_FIRST*6 AH AH_V_M_0 AH_V_M_1
  FLIGHT_HOURS_REMAINING ALERT TERRAIN_FOLLOWING ALT HOME_DIST AH_CH_AIRCRAFT0*5 AH_CH_TYPE4*3
  AH_CH_TYPE5*3 AH_CH_TYPE6*3 AH_CH_TYPE7*3 AH_CH_TYPE8*3 SERVO_PAN_IS_OFFSET_L
  SERVO_PAN_IS_OFFSET_R
`

const view = (id: string, label: string, places: Places<ElementId>, changes = {}): Preview => ({
  id,
  label,
  scene: createScene(
    { elements: placeElements(places), settings: { ...DEFAULT_SETTINGS, ...changes } },
    'flight',
    HD_53,
  ),
})

const digits = Array.from({ length: 10 }, (_, i) => joinDecimals(String(i), String(i))).join(' ')

export const inav: Preview[] = [
  view('flight', 'Flight', FLIGHT),
  view('navigation', 'Navigation', NAVIGATION),
  view('power', 'Power and units', POWER, { units: 'imperial' }),
  view('hud', 'HUD', HUD, HUD_SETTINGS),
  {
    id: 'text',
    label: 'Logo and text',
    hasLogo: true,
    scene: stillScene(() => [
      ...picture('inav', 'LOGO_START', { x: 12, y: 1, width: 10, height: 4 }),
      ...picture('inav', 'PILOT_LOGO_LRG_START', { x: 31, y: 1, width: 10, height: 4 }),
      ...list(17, 6, ['INAV VERSION: 9.1.0']),
      ...list(15, 8, SAMPLE_TEXT),
      ...characterSet(18, 11),
      ...list(12, 16, [digits]),
    ]),
  },
  {
    id: 'symbols',
    label: 'Other symbols',
    scene: stillScene(() => symbolRows('inav', { x: 6, y: 2, width: 41 }, OTHER_SYMBOLS)),
  },
]
