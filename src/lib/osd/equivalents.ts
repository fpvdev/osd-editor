import { packTimer, unpackTimer } from '../betaflight/fileSettings'
import type { Firmware } from '../symbols'
import type { Changes, Values } from '../values'

/** An element of each firmware. The first one of several is used when converting to them. */
interface Row extends Partial<Record<Firmware, string | string[]>> {
  /** They show about the same, but not quite. */
  isClose?: boolean
}

/** For elements that have the same name in both firmwares. */
const inBoth = (id: string): Row => ({ inav: id, betaflight: id })

/**
 * A number after the colon is the look of an element of Betaflight. TIMER stands for both of its
 * timers, and the number is what they count.
 */
const ROWS: Row[] = [
  ...['CROSSHAIRS', 'ARTIFICIAL_HORIZON', 'HORIZON_SIDEBARS'].map(inBoth),
  { ardupilot: 'COMPASS', inav: 'HEADING_GRAPH', betaflight: 'COMPASS_BAR' },
  { ardupilot: 'HEADING', inav: 'HEADING', betaflight: 'NUMERICAL_HEADING' },
  { ardupilot: 'ROLL', inav: 'ATTITUDE_ROLL', betaflight: 'ROLL_ANGLE' },
  { ardupilot: 'PITCH', inav: 'ATTITUDE_PITCH', betaflight: 'PITCH_ANGLE' },
  { ardupilot: 'SIDEBARS', inav: 'HORIZON_SIDEBARS' },
  { inav: 'GFORCE', betaflight: 'G_FORCE' },

  { ardupilot: 'FLTMODE', inav: 'FLYMODE', betaflight: 'FLYMODE' },
  { ardupilot: 'MESSAGE', inav: 'MESSAGES', betaflight: 'WARNINGS' },
  { ardupilot: 'ALTITUDE', inav: 'ALTITUDE', betaflight: ['ALTITUDE:0', 'ALTITUDE:1'] },
  { inav: 'ALTITUDE_MSL', betaflight: ['ALTITUDE:3', 'ALTITUDE:2'] },
  {
    ardupilot: 'ALTITUDE',
    inav: 'ALTITUDE_MSL',
    betaflight: ['ALTITUDE:3', 'ALTITUDE:2'],
    isClose: true,
  },
  { ardupilot: 'RNGF', inav: 'RANGEFINDER', betaflight: 'LIDAR_DIST' },
  { ardupilot: 'VSPEED', inav: 'VERTICAL_SPEED_INDICATOR', betaflight: 'NUMERICAL_VARIO' },
  { ardupilot: 'GSPEED', inav: 'GPS_SPEED', betaflight: 'GPS_SPEED' },
  { ardupilot: 'ASPEED', inav: 'AIR_SPEED', betaflight: 'AIRSPEED' },
  { ardupilot: 'WIND', inav: 'WIND_SPEED_HORIZONTAL' },
  { ardupilot: 'THROTTLE', inav: 'THROTTLE_POS', betaflight: 'THROTTLE_POS' },
  { ardupilot: 'FLTIME', inav: 'FLYTIME', betaflight: ['TIMER:1', 'TIMER:2'] },
  { inav: 'ONTIME', betaflight: 'TIMER:0' },
  { inav: 'ONTIME_FLYTIME', betaflight: 'TIMER:3' },
  { ardupilot: 'FLTIME', inav: 'ONTIME_FLYTIME', betaflight: 'TIMER:3', isClose: true },

  { ardupilot: 'BAT_VOLT', inav: 'MAIN_BATT_VOLTAGE', betaflight: 'MAIN_BATT_VOLTAGE' },
  { ardupilot: 'AVGCELLV', inav: 'MAIN_BATT_CELL_VOLTAGE', betaflight: 'AVG_CELL_VOLTAGE' },
  { ardupilot: 'RESTVOLT', inav: 'SAG_COMPENSATED_MAIN_BATT_VOLTAGE' },
  { ardupilot: 'ACRVOLT', inav: 'MAIN_BATT_SAG_COMPENSATED_CELL_VOLTAGE' },
  { ardupilot: 'CURRENT', inav: 'CURRENT_DRAW', betaflight: 'CURRENT_DRAW' },
  { ardupilot: 'BATUSED', inav: 'MAH_DRAWN', betaflight: 'MAH_DRAWN' },
  { inav: 'POWER', betaflight: 'POWER' },
  { inav: 'WH_DRAWN', betaflight: 'WATT_HOURS_DRAWN' },
  { inav: 'BATTERY_REMAINING_PERCENT', betaflight: 'MAIN_BATT_USAGE:2' },
  {
    inav: 'BATTERY_REMAINING_PERCENT',
    betaflight: ['MAIN_BATT_USAGE:0', 'MAIN_BATT_USAGE:1', 'MAIN_BATT_USAGE:3'],
    isClose: true,
  },
  { ardupilot: 'EFF', inav: 'EFFICIENCY_MAH_PER_KM', betaflight: 'EFFICIENCY' },
  { ardupilot: 'CLIMBEFF', inav: 'CLIMB_EFFICIENCY' },

  { ardupilot: 'SATS', inav: 'GPS_SATS', betaflight: 'GPS_SATS' },
  { ardupilot: 'HDOP', inav: 'GPS_HDOP' },
  ...['HOME_DIR', 'HOME_DIST'].map(inBoth),
  { ardupilot: 'DIST', inav: 'TRIP_DIST', betaflight: 'FLIGHT_DIST' },
  { ardupilot: 'XTRACK', inav: 'CROSS_TRACK_ERROR' },
  {
    ardupilot: 'GPSLAT',
    inav: 'GPS_LAT',
    betaflight: ['GPS_LAT:0', 'GPS_LAT:1', 'GPS_LAT:2'],
  },
  {
    ardupilot: 'GPSLONG',
    inav: 'GPS_LON',
    betaflight: ['GPS_LON:0', 'GPS_LON:1', 'GPS_LON:2'],
  },
  { ardupilot: 'PLUSCODE', inav: 'PLUS_CODE', betaflight: ['GPS_LAT:3', 'GPS_LON:3'] },

  { ardupilot: 'RSSI', inav: 'RSSI_VALUE', betaflight: 'RSSI_VALUE' },
  { ardupilot: ['LINK_Q', 'RC_LQ'], inav: 'LQ_UPLINK', betaflight: 'LINK_QUALITY' },
  { ardupilot: 'RSSIDBM', inav: 'RSSI_DBM', betaflight: 'RSSI_DBM_VALUE' },
  { ardupilot: 'RC_SNR', inav: 'SNR_DB', betaflight: 'RSNR_VALUE' },
  { ardupilot: 'RC_PWR', inav: 'TX_POWER_UPLINK', betaflight: 'TX_UPLINK_POWER' },
  { ardupilot: 'VTX_PWR', inav: 'VTX_POWER', betaflight: 'VTX_CHANNEL:1' },
  { inav: 'VTX_CHANNEL', betaflight: 'VTX_CHANNEL:0' },
  { ardupilot: 'VTX_PWR', betaflight: 'VTX_CHANNEL:0', isClose: true },

  { ardupilot: 'CALLSIGN', inav: 'PILOT_NAME', betaflight: 'PILOT_NAME' },
  { inav: 'CRAFT_NAME', betaflight: 'CRAFT_NAME' },
  { ardupilot: 'CALLSIGN', inav: 'CRAFT_NAME', betaflight: 'CRAFT_NAME', isClose: true },
  {
    ardupilot: 'CLK',
    inav: 'RTC_TIME',
    betaflight: ['RTC_DATETIME:2', 'RTC_DATETIME:0', 'RTC_DATETIME:1'],
  },
  { ardupilot: 'TEMP', inav: 'BARO_TEMPERATURE' },
  { ardupilot: 'ESCTEMP', inav: 'ESC_TEMPERATURE', betaflight: 'ESC_TMP' },
  { ardupilot: 'ESCRPM', inav: 'ESC_RPM', betaflight: 'ESC_RPM' },
  { inav: 'BLACKBOX', betaflight: 'LOG_STATUS' },
  ...['ROLL_PIDS', 'PITCH_PIDS', 'YAW_PIDS', 'DEBUG'].map(inBoth),
]

/** ArduPilot draws these as one element. The parts are in the order from left to right. */
const JOINED: Record<string, { parts: string[]; isRow: boolean }> = {
  HORIZON: { parts: ['CROSSHAIRS', 'ARTIFICIAL_HORIZON'], isRow: false },
  HOME: { parts: ['HOME_DIR', 'HOME_DIST'], isRow: true },
  WAYPOINT: { parts: ['WP_DIRECTION', 'WP_DISTANCE'], isRow: true },
}

const TIMERS = [
  { id: 'ITEM_TIMER_1', name: 'osd_tim1' },
  { id: 'ITEM_TIMER_2', name: 'osd_tim2' },
]

export interface FoundElement {
  id: string
  look?: number
  /** What makes the element show the same. */
  settings?: Changes
}

export interface Equivalent {
  /** Several elements when the other firmware shows them apart. */
  elements: FoundElement[]
  /** The elements stand side by side, and otherwise all of them have the same center. */
  isRow: boolean
  isClose: boolean
}

interface Search {
  from: Firmware
  to: Firmware
  values: Values
  /** What is on in the screen that is converted. */
  isOn: (id: string) => boolean
  /** The values that the elements are added to. */
  target: Values
  /** What the other firmware has. */
  isKnown: (id: string) => boolean
  /** What is on in the screen that gets the elements, and in any of the screens. */
  isTaken: (id: string) => boolean
  isUsed: (id: string) => boolean
}

/** The name of an element in the rows. */
function rowName(firmware: Firmware, id: string, look: number | undefined, values: Values) {
  const timer = firmware === 'betaflight' && TIMERS.find((item) => item.id === id)

  if (timer) {
    return `TIMER:${unpackTimer(values.get(timer.name) ?? 0).source}`
  }

  return look === undefined ? id : `${id}:${look}`
}

/** Takes the timer that counts this already, or one that nobody uses. */
function findTimer(source: number, { target, isTaken, isUsed }: Search): FoundElement | null {
  const timerOf = (name: string) => unpackTimer(target.get(name) ?? 0)
  const same = TIMERS.find(({ id, name }) => timerOf(name).source === source && !isTaken(id))

  if (same) {
    return { id: same.id }
  }

  const free = TIMERS.find(({ id }) => !isUsed(id))

  if (!free) {
    return null
  }

  return {
    id: free.id,
    settings: [[free.name, packTimer({ ...timerOf(free.name), source })]],
  }
}

function findElement(name: string, search: Search): FoundElement | null {
  const [id, number] = name.split(':')

  if (id === 'TIMER') {
    return findTimer(Number(number), search)
  }

  if (!search.isKnown(id)) {
    return null
  }

  // INAV only draws marks until it knows what to write next to them.
  const isLadder = search.from === 'ardupilot' && id === 'HORIZON_SIDEBARS'

  return {
    id,
    ...(number && { look: Number(number) }),
    ...(isLadder && {
      settings: [
        ['osd_left_sidebar_scroll', 2],
        ['osd_right_sidebar_scroll', 1],
      ],
    }),
  }
}

/** Finds one element of ArduPilot for several ones. Only the last of them gives the place. */
function joinParts(id: string, { isOn, isKnown }: Search): Equivalent | null {
  const joined = Object.entries(JOINED).find(([, { parts }]) => parts.includes(id))

  if (!joined || !isKnown(joined[0])) {
    return null
  }

  const [whole, { parts }] = joined
  const isLast = parts.findLast(isOn) === id

  return {
    elements: isLast ? [{ id: whole }] : [],
    isRow: false,
    isClose: !parts.every(isOn),
  }
}

/** Finds what shows the same in another firmware. Returns null when there is nothing like it. */
export function findEquivalent(
  id: string,
  look: number | undefined,
  search: Search,
): Equivalent | null {
  const { from, to, values, isKnown } = search

  if (from === to) {
    return isKnown(id) ? { elements: [{ id, look }], isRow: false, isClose: false } : null
  }

  if (from === 'ardupilot' && id in JOINED) {
    const { parts, isRow } = JOINED[id]
    const elements = parts.filter(isKnown).map((part) => ({ id: part }))

    return elements.length > 0 ? { elements, isRow, isClose: false } : null
  }

  if (to === 'ardupilot') {
    const joined = joinParts(id, search)

    if (joined) {
      return joined
    }
  }

  const names = [rowName(from, id, look, values), id]
  const row = ROWS.find(
    (item) => item[to] && [item[from]].flat().some((name) => names.includes(name!)),
  )
  const element = row && findElement([row[to]!].flat()[0], search)

  return element ? { elements: [element], isRow: false, isClose: row.isClose ?? false } : null
}
