type Params = ReadonlyMap<string, number>

interface Rename {
  from: string
  to: string
  since: Version
  up: (value: number) => number
  down: (value: number) => number
}

/** A name in both of these versions tells which one a set of parameters belongs to. */
const MARKERS = {
  '4.5': { before: 'TRIM_ARSPD_CM', after: 'AIRSPEED_CRUISE' },
  '4.6': { before: 'GPS_TYPE', after: 'GPS1_TYPE' },
  '4.7': { before: 'ARMING_CHECK', after: 'ARMING_SKIPCHK' },
}

type Version = keyof typeof MARKERS
type Entry = [from: string, to: string, scale?: number]

const round = (value: number) => Number(value.toPrecision(7))
const range = (count: number, start = 0) => Array.from({ length: count }, (_, i) => i + start)

const ALL_4_5: Entry[] = [
  ['ARSPD_FBW_MIN', 'AIRSPEED_MIN'],
  ['ARSPD_FBW_MAX', 'AIRSPEED_MAX'],
  ['TRIM_ARSPD_CM', 'AIRSPEED_CRUISE', 0.01],
  ['MIN_GNDSPD_CM', 'MIN_GROUNDSPEED', 0.01],
  ['LIM_ROLL_CD', 'ROLL_LIMIT_DEG', 0.01],
  ['LIM_PITCH_MAX', 'PTCH_LIM_MAX_DEG', 0.01],
  ['LIM_PITCH_MIN', 'PTCH_LIM_MIN_DEG', 0.01],
  ['TRIM_PITCH_CD', 'PTCH_TRIM_DEG', 0.01],
  ['LAND_PITCH_CD', 'LAND_PITCH_DEG', 0.01],
  ['COMPASS_TYPEMASK', 'COMPASS_DISBLMSK'],
  ['ALT_HOLD_RTL', 'RTL_ALTITUDE', 0.01],
  ['ALT_HOLD_FBWCM', 'CRUISE_ALT_FLOOR', 0.01],
  ['Q_LAND_SPEED', 'Q_LAND_FINAL_SPD', 0.01],
  ['Q_VELZ_MAX', 'Q_PILOT_SPD_UP', 0.01],
  ['Q_VELZ_MAX_DN', 'Q_PILOT_SPD_DN', 0.01],
  ['Q_ACCEL_Z', 'Q_PILOT_ACCEL_Z', 0.01],
]

const GPS_4_6 = [1, 2].flatMap((gps): Entry[] => [
  ...['TYPE', 'GNSS_MODE', 'RATE_MS', 'DELAY_MS', 'COM_PORT'].map((name): Entry => [
    `GPS_${name}${gps === 1 ? '' : gps}`,
    `GPS${gps}_${name}`,
  ]),
  ...['X', 'Y', 'Z'].flatMap((axis): Entry[] => [
    [`GPS_POS${gps}_${axis}`, `GPS${gps}_POS_${axis}`],
    [`GPS_MB${gps}_OFS_${axis}`, `GPS${gps}_MB_OFS_${axis}`],
  ]),
  [`GPS_MB${gps}_TYPE`, `GPS${gps}_MB_TYPE`],
  [`GPS_CAN_NODEID${gps}`, `GPS${gps}_CAN_NODEID`],
])

const STREAMS = ['ADSB', 'EXT_STAT', 'EXTRA1', 'EXTRA2', 'EXTRA3', 'PARAMS', 'POSITION']

STREAMS.push('RAW_CTRL', 'RAW_SENS', 'RC_CHAN')

/** Quadplanes have the same controllers as copters, under other names. */
const controllers = (attitude: string, position: string, loiter: string): Entry[] => [
  [`${attitude}_SLEW_YAW`, `${attitude}_RATE_WPY_MAX`, 0.01],
  ...['P', 'R', 'Y'].map((axis): Entry => [
    `${attitude}_ACCEL_${axis}_MAX`,
    `${attitude}_ACC_${axis}_MAX`,
    0.01,
  ]),
  [`${position}_POSXY_P`, `${position}_NE_POS_P`],
  [`${position}_POSZ_P`, `${position}_D_POS_P`],
  [`${position}_JERK_XY`, `${position}_NE_JERK`],
  [`${position}_JERK_Z`, `${position}_D_JERK`],
  ...['P', 'I', 'D', 'FLTE', 'FLTD', 'FF', 'IMAX'].flatMap((name): Entry[] => {
    const scale = name === 'IMAX' ? 0.01 : 1

    return [
      [`${position}_VELXY_${name}`, `${position}_NE_VEL_${name}`, scale],
      [`${position}_VELZ_${name}`, `${position}_D_VEL_${name}`, scale],
    ]
  }),
  ...['P', 'I', 'D'].map((name): Entry => [
    `${position}_ACCZ_${name}`,
    `${position}_D_ACC_${name}`,
    0.1,
  ]),
  [`${position}_ACCZ_IMAX`, `${position}_D_ACC_IMAX`, 0.001],
  ...['FF', 'FLTT', 'FLTE', 'FLTD', 'SMAX', 'PDMX', 'D_FF', 'NEF', 'NTF'].map((name): Entry => [
    `${position}_ACCZ_${name}`,
    `${position}_D_ACC_${name}`,
  ]),
  [`${loiter}_SPEED`, `${loiter}_SPEED_MS`, 0.01],
  [`${loiter}_ACC_MAX`, `${loiter}_ACC_MAX_M`, 0.01],
  [`${loiter}_BRK_ACCEL`, `${loiter}_BRK_ACC_M`, 0.01],
  [`${loiter}_BRK_JERK`, `${loiter}_BRK_JRK_M`, 0.01],
]

const waypoints = (from: string, to: string): Entry[] => [
  [`${from}_SPEED`, `${to}_SPD`, 0.01],
  [`${from}_SPEED_UP`, `${to}_SPD_UP`, 0.01],
  [`${from}_SPEED_DN`, `${to}_SPD_DN`, 0.01],
  [`${from}_RADIUS`, `${to}_RADIUS_M`, 0.01],
  [`${from}_ACCEL`, `${to}_ACC`, 0.01],
  [`${from}_ACCEL_Z`, `${to}_ACC_Z`, 0.01],
  [`${from}_ACCEL_C`, `${to}_ACC_CNR`, 0.01],
]

const ALL_4_7: Entry[] = [
  ['SYSID_THISMAV', 'MAV_SYSID'],
  ['SYSID_MYGCS', 'MAV_GCS_SYSID'],
  ['SYSID_ENFORCE', 'MAV_OPTIONS'],
  ['TELEM_DELAY', 'MAV_TELEM_DELAY'],
  ...range(7).flatMap((port) =>
    STREAMS.map((stream): Entry => [`SR${port}_${stream}`, `MAV${port + 1}_${stream}`]),
  ),
  ...[...range(9, 1), 'A'].flatMap((id): Entry[] => [
    [`RNGFND${id}_MIN_CM`, `RNGFND${id}_MIN`, 0.01],
    [`RNGFND${id}_MAX_CM`, `RNGFND${id}_MAX`, 0.01],
    [`RNGFND${id}_GNDCLEAR`, `RNGFND${id}_GNDCLR`, 0.01],
  ]),
  ['EK3_MAX_FLOW', 'EK3_FLOW_MAX'],
  ['GLIDE_SLOPE_MIN', 'ALT_SLOPE_MIN'],
  ['GLIDE_SLOPE_THR', 'ALT_SLOPE_MAXHGT'],
  ['Q_ANGLE_MAX', 'Q_A_ANGLE_MAX', 0.01],
  ['ANGLE_MAX', 'ATC_ANGLE_MAX', 0.01],
  ...controllers('ATC', 'PSC', 'LOIT'),
  ...controllers('Q_A', 'Q_P', 'Q_LOIT'),
  ...waypoints('WPNAV', 'WP'),
  ...waypoints('Q_WP', 'Q_WP'),
  ['WPNAV_JERK', 'WP_JERK'],
  ['WPNAV_RFND_USE', 'WP_RFND_USE'],
  ['WPNAV_TER_MARGIN', 'WP_TER_MARGIN'],
  ['CIRCLE_RADIUS', 'CIRCLE_RADIUS_M', 0.01],
  ['AVOID_ANGLE_MAX', 'AVOID_ANG_MAX', 0.01],
  ['LAND_SPEED', 'LAND_SPD_MS', 0.01],
  ['LAND_SPEED_HIGH', 'LAND_SPD_HIGH_MS', 0.01],
  ['LAND_ALT_LOW', 'LAND_ALT_LOW_M', 0.01],
  ['RTL_ALT', 'RTL_ALT_M', 0.01],
  ['RTL_ALT_FINAL', 'RTL_ALT_FINAL_M', 0.01],
  ['RTL_CLIMB_MIN', 'RTL_CLIMB_MIN_M', 0.01],
  ['RTL_SPEED', 'RTL_SPEED_MS', 0.01],
  ['PHLD_BRAKE_ANGLE', 'PHLD_BRK_ANGLE', 0.01],
  ['PHLD_BRAKE_RATE', 'PHLD_BRK_RATE'],
  ['PILOT_SPEED_UP', 'PILOT_SPD_UP', 0.01],
  ['PILOT_SPEED_DN', 'PILOT_SPD_DN', 0.01],
  ['PILOT_ACCEL_Z', 'PILOT_ACC_Z', 0.01],
  ['PILOT_TKOFF_ALT', 'PILOT_TKO_ALT_M', 0.01],
]

const toRenames = (since: Version, entries: Entry[]) =>
  entries.map(([from, to, scale = 1]): Rename => ({
    from,
    to,
    since,
    up: (value) => (scale === 1 ? value : round(value * scale)),
    down: (value) => (scale === 1 ? value : round(value / scale)),
  }))

/** All checks except the first bit, which turned on every check. */
const ARMING_CHECKS = 0x1ffffe

function toSkippedChecks(enabled: number) {
  if (enabled === 0) {
    return -1
  }

  return enabled & 1 ? 0 : ~enabled & ARMING_CHECKS
}

function toEnabledChecks(skipped: number) {
  if (skipped === 0) {
    return 1
  }

  return skipped === -1 ? 0 : ~skipped & ARMING_CHECKS
}

/** ArduPilot converts its own parameters like this when it is updated. */
export const RENAMES: Rename[] = [
  ...toRenames('4.5', ALL_4_5),
  ...toRenames('4.6', GPS_4_6),
  ...toRenames('4.7', ALL_4_7),
  {
    from: 'ARMING_CHECK',
    to: 'ARMING_SKIPCHK',
    since: '4.7',
    up: toSkippedChecks,
    down: toEnabledChecks,
  },
]

const byOldName = new Map(RENAMES.map((rename) => [rename.from, rename]))
const byNewName = new Map(RENAMES.map((rename) => [rename.to, rename]))

/** Null when a set has too few parameters to tell. */
function isSince(params: Params, version: Version) {
  const { before, after } = MARKERS[version]

  if (params.has(after)) {
    return true
  }

  return params.has(before) ? false : null
}

/** The descriptions of the parameters are of this version. */
export const isLatest = (params: Params) => isSince(params, '4.7') === true

export interface AdaptedParam {
  name: string
  value: number
  /** The name in the other version. */
  origin?: string
}

/** Gives the parameters the names and the units of the version that the target has. */
export function adaptParams(params: Params, target: Params): AdaptedParam[] {
  const adapted: AdaptedParam[] = []

  for (const [name, value] of params) {
    const newer = byOldName.get(name)
    const older = byNewName.get(name)
    let next: AdaptedParam = { name, value }

    if (!target.has(name)) {
      if (newer && (target.has(newer.to) || isSince(target, newer.since) === true)) {
        next = { name: newer.to, value: newer.up(value), origin: name }
      } else if (older && (target.has(older.from) || isSince(target, older.since) === false)) {
        next = { name: older.from, value: older.down(value), origin: name }
      }
    }

    // A file can have both names. The right one is taken as it is.
    if (!next.origin || !params.has(next.name)) {
      adapted.push(next)
    }
  }

  return adapted
}
