import type { Blackbox } from '../../blackbox/blackbox'
import { seriesOf } from '../../log/series'
import type { ElementId } from '../elements'
import type { Readings } from '../readings'

import { hasBit, STATE } from './flags'
import type { readFlight } from './readings'

/** Values that INAV does not write to its log. The elements with them are not shown. */
export const UNKNOWN = {
  minGroundSpeed: 0,
  totalDistance: 0,
  rssiDbm: 0,
  antenna: 0,
  signalToNoise: 0,
  linkQuality: 0,
  downlinkQuality: 0,
  radioRate: 0,
  radioBand: '',
  radioMode: '',
  radioPower: 0,
  downlinkPower: 0,
  mission: '',
  remainingFlightTime: 0,
  remainingDistance: 0,
  date: new Date(0),
  courseHold: null,
  crossTrack: null,
  isAltitudeAdjusted: false,
  vtx: { band: '', channel: '', power: '' },
  switches: [0, 0, 0, 0],
  panOffset: 0,
  profile: 0,
  logNumber: 0,
  pilotName: '',
  planes: 0,
  plane: null,
  peers: [],
  waypoints: [],
  fence: null,
  burstTime: 0,
  variables: [],
  conditions: [],
} satisfies Partial<Readings>

const NEVER_LOGGED: ElementId[] = [
  ...(['RSSI_DBM', 'LQ_UPLINK', 'LQ_DOWNLINK', 'SNR_DB', 'TX_POWER_UPLINK'] as const),
  ...(['RX_POWER_DOWNLINK', 'RX_BAND', 'RX_MODE', 'RC_SOURCE'] as const),
  ...(['VTX_CHANNEL', 'VTX_POWER', 'PAN_SERVO_CENTRED'] as const),
  ...(['SWITCH_INDICATOR_0', 'SWITCH_INDICATOR_1'] as const),
  ...(['SWITCH_INDICATOR_2', 'SWITCH_INDICATOR_3'] as const),
  ...(['MISSION', 'ODOMETER', 'BLACKBOX', 'ACTIVE_PROFILE', 'VERSION', 'DEBUG'] as const),
  ...(['ADSB_WARNING', 'ADSB_INFO', 'FORMATION_FLIGHT'] as const),
  ...(['GVAR_0', 'GVAR_1', 'GVAR_2', 'GVAR_3'] as const),
  ...(['CUSTOM_ELEMENT_1', 'CUSTOM_ELEMENT_2', 'CUSTOM_ELEMENT_3', 'CUSTOM_ELEMENT_4'] as const),
  ...(['CUSTOM_ELEMENT_5', 'CUSTOM_ELEMENT_6', 'CUSTOM_ELEMENT_7', 'CUSTOM_ELEMENT_8'] as const),
  ...(['REMAINING_FLIGHT_TIME_BEFORE_RTH', 'REMAINING_DISTANCE_BEFORE_RTH'] as const),
  ...(['PLIMIT_REMAINING_BURST_TIME', 'PLIMIT_ACTIVE_CURRENT_LIMIT'] as const),
  ...(['PLIMIT_ACTIVE_POWER_LIMIT', 'NAV_MIN_GROUND_SPEED', 'MULTI_FUNCTION'] as const),
  ...(['COURSE_HOLD_ERROR', 'COURSE_HOLD_ADJUSTMENT', 'CROSS_TRACK_ERROR'] as const),
  ...(['COURSE_TO_FENCE', 'H_DIST_TO_FENCE', 'V_DIST_TO_FENCE'] as const),
  ...(['ROLL_PIDS', 'PITCH_PIDS', 'YAW_PIDS', 'LEVEL_PIDS', 'POS_XY_PIDS'] as const),
  ...(['POS_Z_PIDS', 'VEL_XY_PIDS', 'VEL_Z_PIDS', 'HEADING_P'] as const),
  ...(['BOARD_ALIGN_ROLL', 'BOARD_ALIGN_PITCH', 'RC_EXPO', 'RC_YAW_EXPO'] as const),
  ...(['THROTTLE_EXPO', 'PITCH_RATE', 'ROLL_RATE', 'YAW_RATE', 'MANUAL_RC_EXPO'] as const),
  ...(['MANUAL_RC_YAW_EXPO', 'MANUAL_PITCH_RATE', 'MANUAL_ROLL_RATE'] as const),
  ...(['MANUAL_YAW_RATE', 'NAV_FW_CRUISE_THR', 'NAV_FW_PITCH2THR'] as const),
  ...(['FW_MIN_THROTTLE_DOWN_PITCH_ANGLE', 'NAV_FW_ALT_CONTROL_RESPONSE'] as const),
  ...(['NAV_FW_CONTROL_SMOOTHNESS', 'NAV_WP_MULTI_MISSION_INDEX', 'FW_LEVEL_TRIM'] as const),
  ...(['TPA', 'TPA_TIME_CONSTANT', 'FW_ALT_PID_OUTPUTS', 'FW_POS_PID_OUTPUTS'] as const),
  ...(['MC_VEL_X_PID_OUTPUTS', 'MC_VEL_Y_PID_OUTPUTS', 'MC_VEL_Z_PID_OUTPUTS'] as const),
  'MC_POS_XYZ_P_OUTPUTS',
]

const NEED_VOLTAGE: ElementId[] = [
  ...(['MAIN_BATT_VOLTAGE', 'MAIN_BATT_CELL_VOLTAGE', 'BATTERY_REMAINING_PERCENT'] as const),
  ...(['SAG_COMPENSATED_MAIN_BATT_VOLTAGE', 'MAIN_BATT_SAG_COMPENSATED_CELL_VOLTAGE'] as const),
]

const NEED_CURRENT: ElementId[] = [
  ...(['CURRENT_DRAW', 'MAH_DRAWN', 'WH_DRAWN', 'POWER', 'BATTERY_REMAINING_CAPACITY'] as const),
  ...(['EFFICIENCY_MAH_PER_KM', 'EFFICIENCY_WH_PER_KM', 'CLIMB_EFFICIENCY'] as const),
  'POWER_SUPPLY_IMPEDANCE',
]

const NEED_GPS: ElementId[] = [
  ...(['GPS_SPEED', 'GPS_MAX_SPEED', '3D_SPEED', '3D_MAX_SPEED', 'GPS_SATS', 'GPS_HDOP'] as const),
  ...(['GPS_LAT', 'GPS_LON', 'PLUS_CODE', 'HOME_DIR', 'HOME_DIST', 'HOME_HEADING_ERROR'] as const),
  ...(['TRIP_DIST', 'GROUND_COURSE', 'AZIMUTH', 'ALTITUDE_MSL', 'GLIDESLOPE'] as const),
  ...(['GLIDE_RANGE', 'MAP_NORTH', 'MAP_TAKEOFF', 'RADAR', 'MAP_SCALE', 'MAP_REFERENCE'] as const),
  ...(['EFFICIENCY_MAH_PER_KM', 'EFFICIENCY_WH_PER_KM'] as const),
]

const NEED_POSITION: ElementId[] = [
  ...(['ALTITUDE', 'ALTITUDE_MSL', 'VARIO', 'VERTICAL_SPEED_INDICATOR', 'TRIP_DIST'] as const),
  ...(['GLIDESLOPE', 'GLIDE_TIME_REMAINING', 'GLIDE_RANGE', 'CLIMB_EFFICIENCY'] as const),
]

const NEED_ATTITUDE: ElementId[] = [
  ...(['ARTIFICIAL_HORIZON', 'ATTITUDE_ROLL', 'ATTITUDE_PITCH'] as const),
  ...(['HEADING', 'HEADING_GRAPH'] as const),
]

/** Decidegrees that INAV writes for a sensor without a value. */
const NO_TEMPERATURE = -1250

/** Finds the elements that cannot be shown. What the log has depends on its settings. */
export function findMissing(
  { main, slow }: Blackbox,
  { power, gps, hasDate }: ReturnType<typeof readFlight>,
): ReadonlySet<string> {
  const has = (name: string) => seriesOf(main, name).times.length > 0
  const isUsed = (name: string) => seriesOf(slow, name).values.some((value) => value !== 0)

  const hasTemperature = (name: string) =>
    seriesOf(slow, name).values.some((value) => value !== NO_TEMPERATURE)

  const hasEscSensor = seriesOf(slow, 'stateFlags').values.some((flags) =>
    hasBit(flags, STATE.hasEscSensor),
  )

  const conditional: [isKnown: boolean, elements: ElementId[]][] = [
    [power.hasVoltage, NEED_VOLTAGE],
    [power.hasCurrent, NEED_CURRENT],
    [gps.hasGps, NEED_GPS],
    [has('navPos[2]'), NEED_POSITION],
    [has('attitude[0]'), NEED_ATTITUDE],
    [has('accSmooth[0]'), ['GFORCE', 'GFORCE_X', 'GFORCE_Y', 'GFORCE_Z']],
    [has('rssi'), ['RSSI_VALUE']],
    [has('rcData[3]'), ['THROTTLE_POS']],
    [has('rcCommand[3]'), ['SCALED_THROTTLE_POS', 'THROTTLE_GAUGE']],
    [has('surfaceRaw'), ['RANGEFINDER']],
    [seriesOf(main, 'AirSpeed').values.some(Boolean), ['AIR_SPEED', 'AIR_MAX_SPEED']],
    [hasDate, ['RTC_TIME']],
    [hasEscSensor, ['ESC_RPM', 'ESC_TEMPERATURE']],
    [isUsed('wind[0]'), ['WIND_SPEED_HORIZONTAL', 'WIND_SPEED_VERTICAL']],
    [hasTemperature('IMUTemperature'), ['IMU_TEMPERATURE']],
    [hasTemperature('baroTemperature'), ['BARO_TEMPERATURE']],
    ...Array.from({ length: 8 }, (_, i): [boolean, ElementId[]] => [
      hasTemperature(`sens${i}Temp`),
      [`TEMP_SENSOR_${i}_TEMPERATURE` as ElementId],
    ]),
  ]

  return new Set([
    ...NEVER_LOGGED,
    ...conditional.flatMap(([isKnown, elements]) => (isKnown ? [] : elements)),
  ])
}
