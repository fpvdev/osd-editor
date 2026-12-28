import type { Blackbox } from '../../blackbox/blackbox'
import { seriesOf } from '../../log/series'
import type { ElementId } from '../elements'
import type { Readings } from '../readings'

import type { readFlight } from './readings'

/** Values that Betaflight does not write to its log. The elements with them are not shown. */
export const UNKNOWN = {
  pdop: 0,
  rssiDbm: 0,
  antenna: null,
  signalToNoise: 0,
  linkQuality: 0,
  radioMode: 0,
  radioPower: 0,
  auxiliary: 0,
  escTemperature: 0,
  coreTemperature: 0,
  isReady: false,
  isAntiGravityActive: false,
  isPositionHoldReady: false,
  date: new Date(0),
  lapTimes: { current: 0, previous: 0, bestThree: 0 },
  logNumber: null,
  flightCount: 0,
  pilotName: '',
  vtx: { band: '', channel: '', power: '' },
  adjustment: null,
  map: { aircraft: [0, 0], waypoints: [], trail: [], hiddenWaypoint: null, isScaleShown: false },
  waypoint: null,
} satisfies Partial<Readings>

const NEVER_LOGGED: ElementId[] = [
  ...(['LINK_QUALITY', 'RSSI_DBM_VALUE', 'RSNR_VALUE', 'TX_UPLINK_POWER', 'VTX_CHANNEL'] as const),
  ...(['ROLL_PIDS', 'PITCH_PIDS', 'YAW_PIDS', 'DEBUG', 'DEBUG2', 'PIDRATE_PROFILE'] as const),
  ...(['RATE_PROFILE_NAME', 'PID_PROFILE_NAME', 'BATTERY_PROFILE_NAME'] as const),
  ...(['ESC_TMP', 'CORE_TEMPERATURE', 'ADJUSTMENT_RANGE', 'ANTI_GRAVITY', 'LOG_STATUS'] as const),
  ...(['TOTAL_FLIGHTS', 'AUX_VALUE', 'READY_MODE', 'POS_HOLD_READY', 'NAV_MAP'] as const),
  ...(['GPS_LAP_TIME_CURRENT', 'GPS_LAP_TIME_PREVIOUS', 'GPS_LAP_TIME_BEST3'] as const),
  ...(['CUSTOM_MSG0', 'CUSTOM_MSG1', 'CUSTOM_MSG2', 'CUSTOM_MSG3', 'CUSTOM_SERIAL_TEXT'] as const),
  ...(['WP_NUMBER', 'WP_CURRENT_LAT', 'WP_CURRENT_LON', 'WP_CURRENT_ALT'] as const),
  ...(['WP_DISTANCE', 'WP_DIRECTION', 'WP_NEXT_NUMBER', 'WP_ETA'] as const),
]

/** Finds the elements that cannot be shown. What the log has depends on its settings. */
export function findMissing({ main }: Blackbox, flight: ReturnType<typeof readFlight>) {
  const { power, gps, hasAttitude, hasHeading, hasAltitude, hasDate } = flight
  const has = (name: string) => seriesOf(main, name).times.length > 0

  const conditional: [isKnown: boolean, elements: ElementId[]][] = [
    [power.hasVoltage, ['MAIN_BATT_VOLTAGE', 'AVG_CELL_VOLTAGE']],
    [
      power.hasCurrent,
      ['CURRENT_DRAW', 'MAH_DRAWN', 'POWER', 'WATT_HOURS_DRAWN', 'EFFICIENCY', 'MAIN_BATT_USAGE'],
    ],
    [power.hasCurrent, ['REMAINING_TIME_ESTIMATE']],
    [gps.hasGps, ['GPS_SPEED', 'GPS_SATS', 'GPS_LAT', 'GPS_LON', 'HOME_DIST', 'FLIGHT_DIST']],
    [gps.hasGps && hasHeading, ['HOME_DIR']],
    [gps.hasGps, ['EFFICIENCY']],
    [hasHeading, ['NUMERICAL_HEADING', 'COMPASS_BAR']],
    [hasAttitude, ['ARTIFICIAL_HORIZON', 'PITCH_ANGLE', 'ROLL_ANGLE', 'UP_DOWN_REFERENCE']],
    [hasAttitude, ['FLIP_ARROW']],
    [hasAltitude, ['ALTITUDE', 'NUMERICAL_VARIO']],
    [has('accSmooth[0]'), ['G_FORCE']],
    [has('rssi'), ['RSSI_VALUE']],
    [has('rcCommand[0]'), ['STICK_OVERLAY_LEFT', 'STICK_OVERLAY_RIGHT', 'RC_CHANNELS']],
    [has('rcCommand[3]'), ['THROTTLE_POS']],
    [has('eRPM[0]'), ['ESC_RPM', 'ESC_RPM_FREQ', 'MOTOR_DIAG']],
    [has('surfaceRaw'), ['LIDAR_DIST']],
    [has('pitot[0]'), ['AIRSPEED']],
    [hasDate, ['RTC_DATETIME']],
  ]

  return new Set<string>([
    ...NEVER_LOGGED,
    ...conditional.flatMap(([isKnown, elements]) => (isKnown ? [] : elements)),
  ])
}
