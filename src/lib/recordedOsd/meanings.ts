import { MODE_KINDS as ARDUPILOT_MODES } from '../ardupilot/log/modes'
import { MODE_KINDS as BETAFLIGHT_MODES } from '../betaflight/log/states'
import { MODE_KINDS as INAV_MODES } from '../inav/log/states'
import { symbolCode, symbolCodes, type Firmware } from '../symbols'

/**
 * Icons begin an element and units end it. The symbols of a drawing belong together wherever they
 * are.
 */
export type SymbolRole = 'icon' | 'unit' | 'drawing'

export interface Meaning {
  role: SymbolRole
  /** The name of the element that has the symbol. */
  label: string
}

/** Constants of the firmware by the name of the element. */
type SymbolNames = Record<SymbolRole, Record<string, string[]>>

/** An element of its own. ArduPilot has its arrows inside of other elements. */
export const HOME_DIRECTION = 'Home direction'
export const STICKS = 'Stick overlay'

const BATTERY = ['FULL', '5', '4', '3', '2', '1', 'EMPTY'].map((level) => `BATT_${level}`)
const COMPASS = ['N', 'S', 'E', 'W', 'DIVIDED_LINE', 'LINE'].map((part) => `HEADING_${part}`)
const arrows = (first: number, last: number) =>
  Array.from({ length: last - first + 1 }, (_, i) => `ARROW_${first + i}`)

const NAMES: Record<Firmware, SymbolNames> = {
  betaflight: {
    drawing: {
      Horizon: Array.from({ length: 9 }, (_, i) => `AH_BAR9_${i}`),
      'Horizon sides': ['AH_DECORATION', 'AH_LEFT', 'AH_RIGHT'],
      Crosshair: ['AH_CENTER_LINE', 'AH_CENTER', 'AH_CENTER_LINE_RIGHT'],
      Compass: COMPASS,
      [STICKS]: [
        ...['SPRITE_HIGH', 'SPRITE_MID', 'SPRITE_LOW', 'CENTER', 'VERTICAL', 'HORIZONTAL'],
      ].map((part) => `STICK_OVERLAY_${part}`),
    },
    icon: {
      RSSI: ['RSSI'],
      Throttle: ['THR'],
      Blackbox: ['BBLOG'],
      'Home distance': ['HOMEFLAG'],
      [HOME_DIRECTION]: [
        ...['OVER_HOME', 'ARROW_SOUTH', 'ARROW_EAST', 'ARROW_NORTH', 'ARROW_WEST'],
        ...[...arrows(2, 4), ...arrows(6, 8), ...arrows(10, 12), ...arrows(14, 16)],
      ],
      'Roll angle': ['ROLL'],
      'Pitch angle': ['PITCH'],
      Satellites: ['SAT_L', 'SAT_R'],
      Speed: ['SPEED'],
      'Flight distance': ['TOTAL_DISTANCE'],
      'Vertical speed': ['ARROW_SMALL_UP', 'ARROW_SMALL_DOWN'],
      'Lap time': ['PREV_LAP_TIME'],
      Temperature: ['TEMPERATURE'],
      'Link quality': ['LINK_QUALITY'],
      Altitude: ['ALTITUDE'],
      Latitude: ['LAT'],
      Longitude: ['LON'],
      'Battery usage': ['START', 'FULL', 'HALF', 'EMPTY', 'END', 'CLOSE'].map((p) => `PB_${p}`),
      'Battery voltage': [...BATTERY, 'MAIN_BATT'],
      'Time since power-on': ['ON_M'],
      'Flight time': ['FLY_M'],
    },
    unit: {
      Voltage: ['VOLT'],
      Current: ['AMP'],
      'Used capacity': ['MAH'],
      Distance: ['M', 'FT', 'KM', 'MILES'],
      Speed: ['KPH', 'MPH', 'MPS', 'FTPS'],
      Temperature: ['C', 'F'],
    },
  },
  inav: {
    drawing: {
      Horizon: ['AH_H_START', 'AH_V_START'],
      'Horizon sides': [
        ...['AH_DECORATION_UP', 'AH_DECORATION_DOWN', 'AH_LEFT', 'AH_RIGHT'],
        ...['AH_DECORATION_MIN', 'AH_DECORATION'],
      ],
      Crosshair: [
        ...['AH_CH_LEFT', 'AH_CH_RIGHT', 'AH_CH_CENTER'],
        ...[3, 4, 5, 6, 7, 8].map((type) => `AH_CH_TYPE${type}`),
        ...[0, 1, 2, 3, 4].map((part) => `AH_CH_AIRCRAFT${part}`),
      ],
      Compass: COMPASS,
      'Points on the horizon': [
        ...['L', 'R', 'U', 'D'].flatMap((side) => [1, 2, 3].map((n) => `HUD_ARROWS_${side}${n}`)),
        ...['HUD_CARDINAL', ...[0, 1, 2, 3, 4].map((level) => `HUD_SIGNAL_${level}`)],
      ],
    },
    icon: {
      RSSI: ['RSSI', '2RSS'],
      'Link quality': ['LQ'],
      'Signal to noise': ['SNR'],
      'Transmitter power': ['VTX_POWER'],
      Latitude: ['LAT'],
      Longitude: ['LON'],
      Azimuth: ['AZIMUTH'],
      Satellites: ['SAT_L', 'SAT_R'],
      HDOP: ['HDP_L', 'HDP_R'],
      Heading: ['HEADING'],
      'Ground course': ['GROUND_COURSE'],
      'Home distance': ['HOME', 'HOME_DIST'],
      [HOME_DIRECTION]: [
        ...['HOME_NEAR', 'ARROW_UP', 'ARROW_RIGHT', 'ARROW_DOWN', 'ARROW_LEFT'],
        ...[...arrows(2, 4), ...arrows(6, 8), ...arrows(10, 12), ...arrows(14, 16)],
      ],
      'Map scale': ['SCALE'],
      'Battery voltage': BATTERY,
      Throttle: ['THR', 'AUTO_THR0', 'AUTO_THR1'],
      'Air speed': ['AIR'],
      'Flight distance': ['TRIP_DIST', 'ODOMETER'],
      'Vertical speed': ['VARIO_UP_2A', 'VARIO_UP_1A', 'VARIO_DOWN_1A', 'VARIO_DOWN_2A'],
      Wind: ['WIND_HORIZONTAL', 'WIND_VERTICAL', 'DECORATION'],
      'Time since power-on': ['ON_H', 'ON_M'],
      'Flight time': ['FLY_H', 'FLY_M'],
      Clock: ['CLOCK'],
      'Remaining flight time': ['FLIGHT_MINS_REMAINING', 'FLIGHT_HOURS_REMAINING'],
      'Remaining flight distance': ['FLIGHT_DIST_REMAINING'],
      Glide: ['GLIDESLOPE', 'GLIDE_DIST', 'GLIDE_MINS'],
      Waypoint: ['WAYPOINT', 'CROSS_TRACK_ERROR'],
      'Roll angle': ['ROLL_LEFT', 'ROLL_LEVEL', 'ROLL_RIGHT'],
      'Pitch angle': ['PITCH_UP', 'PITCH_DOWN'],
      'G-force': ['GFORCE', 'GFORCE_X', 'GFORCE_Y', 'GFORCE_Z'],
      Temperature: ['TEMP_SENSOR_FIRST', 'BARO_TEMP', 'IMU_TEMP', 'TEMP', 'ESC_TEMP'],
      Maximum: ['MAX'],
      Profile: ['PROFILE'],
      'Minimum ground speed': ['MIN_GROUND_SPEED'],
      'Terrain following': ['TERRAIN_FOLLOWING'],
      'ADS-B': ['ADSB'],
      Blackbox: ['BLACKBOX'],
      Radio: ['RX_BAND', 'RX_MODE'],
    },
    unit: {
      Voltage: ['VOLT'],
      Current: ['AMP'],
      'Used capacity': ['MAH', 'AH'],
      'Used energy': ['WH'],
      Power: ['WATT', 'KILOWATT'],
      'Transmitter power': ['MW'],
      Efficiency: [
        ...['KM', 'MI', 'NM'].flatMap((unit) => [`MAH_${unit}_0`, `MAH_${unit}_1`, `WH_${unit}`]),
        ...['AH_KM', 'AH_MI', 'AH_NM'],
      ],
      'Climb efficiency': ['AH_V_FT_0', 'AH_V_FT_1', 'AH_V_M_0', 'AH_V_M_1'],
      'Battery impedance': ['MILLIOHM'],
      Altitude: ['ALT_M', 'ALT_KM', 'ALT_FT', 'ALT_KFT'],
      Distance: [
        ...['DIST_M', 'DIST_KM', 'DIST_FT', 'DIST_MI', 'DIST_NM'],
        ...['FT', 'M', 'KM', 'MI', 'NM'],
      ],
      Speed: ['KMH', 'MPH', 'KT'],
      '3D speed': ['3D_KMH', '3D_MPH', '3D_KT'],
      'Vertical speed': ['MS', 'FTS', '100FTM'],
      'Motor speed': ['RPM'],
      Temperature: ['TEMP_F', 'TEMP_C'],
      Signal: ['DB', 'DBM'],
    },
  },
  ardupilot: {
    drawing: {
      Horizon: ['AH_H_START', 'AH_V_START'],
      'Horizon sides': [
        ...['R_ARROW', 'L_ARROW', ...'ABCDEFGHIJ'].map((part) => `SIDEBAR_${part}`),
      ],
      Crosshair: ['AH_CENTER_LINE_LEFT', 'AH_CENTER_LINE_RIGHT', 'AH_CENTER'],
      Compass: COMPASS,
    },
    icon: {
      RSSI: ['RSSI'],
      'Link quality': ['LQ'],
      'Signal to noise': ['SNR'],
      Antenna: ['ANT'],
      Satellites: ['SAT_L', 'SAT_R'],
      HDOP: ['HDOP_L', 'HDOP_R'],
      Latitude: ['GPS_LAT'],
      Longitude: ['GPS_LONG'],
      Home: ['HOME'],
      Direction: ['ARROW_START'],
      Heading: ['HEADING'],
      Wind: ['WIND', 'WSPD'],
      'Battery voltage': ['BATT_FULL', 'BATT_UNKNOWN'],
      'Air speed': ['ASPD'],
      'Ground speed': ['GSPD'],
      'Vertical speed': ['VSPD', 'UP_UP', 'UP', 'DOWN', 'DOWN_DOWN'],
      'Flight time': ['FLY'],
      Clock: ['CLK'],
      Waypoint: ['WPNO', 'WPDIR', 'WPDST', 'XERR'],
      'Roll angle': ['ROLL', 'ROLLR', 'ROLLL'],
      'Pitch angle': ['PITCH', 'PTCHUP', 'PTCHDWN'],
      'Altitude over terrain': ['TERALT'],
      'Range finder': ['RNGFD'],
      Efficiency: ['EFF'],
      Fence: ['FENCE_ENABLED', 'FENCE_DISABLED'],
    },
    unit: {
      Voltage: ['VOLT'],
      Current: ['AMP'],
      'Used capacity': ['MAH', 'AH'],
      'Used energy': ['WH'],
      Power: ['WATT'],
      'Transmitter power': ['MW'],
      Altitude: ['ALT_M', 'ALT_FT'],
      Distance: ['M', 'KM', 'FT', 'MI', 'NM'],
      Speed: ['KMH', 'MPH', 'KN', 'MS', 'FS'],
      'Vertical speed': ['FTMIN'],
      'Motor speed': ['RPM'],
      Temperature: ['DEGREES_C', 'DEGREES_F'],
      Signal: ['DB', 'DBM'],
      'Flight mode': ['DISARMED'],
    },
  },
}

const MODES: Record<Firmware, ReadonlySet<string>> = {
  betaflight: new Set(Object.values(BETAFLIGHT_MODES).flat()),
  inav: new Set(Object.values(INAV_MODES).flat()),
  ardupilot: new Set(Object.values(ARDUPILOT_MODES).flat()),
}

/** Digits with a part of the decimal point. The second half of the point is in the next one. */
const POINT_DIGITS: Partial<Record<Firmware, { withPoint: string; afterPoint: string }>> = {
  inav: { withPoint: 'SYM_ZERO_HALF_TRAILING_DOT', afterPoint: 'SYM_ZERO_HALF_LEADING_DOT' },
  ardupilot: { withPoint: 'SYM_DIG_OFS_1', afterPoint: 'SYM_DIG_OFS_2' },
}

function digitsOf(firmware: Firmware) {
  const names = POINT_DIGITS[firmware]

  return new Map(
    names && [
      ...symbolCodes(firmware, names.withPoint).map((code, i) => [code, `${i}.`] as const),
      ...symbolCodes(firmware, names.afterPoint).map((code, i) => [code, String(i)] as const),
    ],
  )
}

const FIRST_CHARACTER = 0x20
const LAST_CHARACTER = 0x5f

/** Tells what the symbols of a firmware mean on the screen. */
export function createMeanings(firmware: Firmware) {
  const digits = digitsOf(firmware)
  const meanings = new Map<number, Meaning>()

  for (const [role, elements] of Object.entries(NAMES[firmware])) {
    for (const [label, names] of Object.entries(elements)) {
      for (const code of names.flatMap((name) => symbolCodes(firmware, `SYM_${name}`))) {
        meanings.set(code, { role: role as SymbolRole, label })
      }
    }
  }

  return {
    meaningOf: (glyph: number) => meanings.get(symbolCode(firmware, glyph)),
    /** Icons have no character. */
    characterOf: (glyph: number) => {
      const code = symbolCode(firmware, glyph)
      const isCharacter = code >= FIRST_CHARACTER && code <= LAST_CHARACTER && !meanings.has(code)

      return digits.get(code) ?? (isCharacter ? String.fromCharCode(code) : '')
    },
    isMode: (text: string) => MODES[firmware].has(text),
  }
}

export type Meanings = ReturnType<typeof createMeanings>
