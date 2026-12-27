import { placeParams, type Places } from '../../ardupilot/places'
import { createScene } from '../../ardupilot/scene'
import { HD_53 } from '../display'
import { symbolText } from '../firmware'

import { characterSet, list, SAMPLE_TEXT, stillScene, symbolRows, type Preview } from './parts'

const FLIGHT: Places = {
  HORIZON: [26, 9],
  SIDEBARS: [16, 6],
  COMPASS: [26, 1],
  HEADING: [24, 2],
  RSSI: [1, 1],
  RC_LQ: [1, 2],
  RC_SNR: [1, 3],
  RC_ANT: [1, 4],
  SATS: [48, 1],
  HDOP: [47, 2],
  HOME: [45, 3],
  GPSLAT: [40, 4],
  GPSLONG: [40, 5],
  ASPEED: [7, 8],
  GSPEED: [7, 10],
  ALTITUDE: [40, 9],
  VSPEED: [40, 8],
  TER_HGT: [40, 10],
  MESSAGE: [20, 14],
  WAYPOINT: [1, 14],
  WIND: [1, 15],
  ROLL: [1, 16],
  PITCH: [1, 17],
  BAT_VOLT: [1, 18],
  CURRENT: [9, 18],
  BATUSED: [16, 18],
  EFF: [23, 18],
  RPM: [30, 18],
  FENCE: [51, 14],
  FLTMODE: [48, 15],
  THROTTLE: [48, 16],
  CLK: [46, 17],
  FLTIME: [45, 18],
}

const STATUS: Places = {
  HORIZON: [26, 9],
  HEADING: [24, 1],
  RESTVOLT: [1, 1],
  AVGCELLV: [1, 2],
  VTX_PWR: [1, 3],
  RC_PWR: [1, 4],
  RSSIDBM: [1, 5],
  XTRACK: [46, 1],
  DIST: [46, 2],
  RNGF: [47, 3],
  STATS: [46, 5],
  ASPEED: [10, 9],
  GSPEED: [10, 10],
  ALTITUDE: [37, 9],
  VSPEED: [37, 10],
  FLAP: [1, 14],
  TEMP: [1, 15],
  CLIMBEFF: [1, 16],
  ESCTEMP: [1, 17],
  ESCRPM: [1, 18],
  CALLSIGN: [23, 18],
  PLUSCODE: [41, 14],
  FLTMODE: [48, 16],
  FLTIME: [45, 18],
}

const IMPERIAL = 1
const CELLS = 4
/** The alarm for the RSSI in percent is compared with the one in dBm too. */
const NO_RSSI_ALARM = -128

const PARAMS = {
  flight: placeParams(FLIGHT),
  status: new Map([
    ...placeParams(STATUS),
    ['OSD_UNITS', IMPERIAL],
    ['OSD_CELL_COUNT', CELLS],
    ['OSD_W_RSSI', NO_RSSI_ALARM],
  ]),
}

/** Symbols of rare settings, and those that ArduPilot has but never shows. */
const OTHER_SYMBOLS = `
  ARMED DISARMED DEGREES_C WIND RADIUS HEADING BATT_UNKNOWN ROLL PITCH DPS WH WATT AH KM KN NM G
  VSPD WPDIR WPDST FTMIN FENCE_DISABLED ARROW_LEFT ARROW_RIGHT
`

const symbol = symbolText('ardupilot')
const digits = Array.from({ length: 10 }, (_, i) => symbol('DIG_OFS_1', i) + symbol('DIG_OFS_2', i))

export const ardupilot: Preview[] = [
  { id: 'flight', label: 'Flight', scene: createScene(PARAMS.flight, 1, 'flight', HD_53) },
  {
    id: 'status',
    label: 'Status and units',
    scene: createScene(PARAMS.status, 1, 'flight', HD_53),
  },
  {
    id: 'text',
    label: 'Text',
    scene: stillScene(() => [
      ...list(15, 2, SAMPLE_TEXT),
      ...characterSet(18, 5),
      ...list(12, 10, [digits.join(' ')]),
      ...symbolRows('ardupilot', { x: 6, y: 13, width: 41 }, OTHER_SYMBOLS),
    ]),
  },
]
