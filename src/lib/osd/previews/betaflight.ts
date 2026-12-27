import { SEVERITY } from '../../betaflight/draw'
import type { ElementId } from '../../betaflight/elements'
import { createScene } from '../../betaflight/scene'
import { DEFAULT_SETTINGS } from '../../betaflight/settings'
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
  CROSSHAIRS: [24, 9],
  ARTIFICIAL_HORIZON: [25, 5],
  HORIZON_SIDEBARS: [25, 9],
  COMPASS_BAR: [21, 1],
  HOME_DIR: [25, 2],
  LINK_QUALITY: [1, 1],
  RSSI_DBM_VALUE: [1, 2],
  GPS_SATS: [48, 1],
  HOME_DIST: [47, 2],
  FLIGHT_DIST: [46, 3],
  GPS_LAT: [41, 4],
  GPS_LON: [41, 5],
  GPS_SPEED: [11, 9],
  ALTITUDE: [34, 9],
  NUMERICAL_VARIO: [34, 10],
  WARNINGS: [20, 13],
  CORE_TEMPERATURE: [1, 14],
  ROLL_ANGLE: [1, 15],
  PITCH_ANGLE: [1, 16],
  AVG_CELL_VOLTAGE: [1, 17],
  MAIN_BATT_VOLTAGE: [1, 18],
  CURRENT_DRAW: [10, 18],
  MAH_DRAWN: [18, 18],
  MAIN_BATT_USAGE: [19, 17],
  CRAFT_NAME: [28, 18],
  LOG_STATUS: [49, 14],
  FLYMODE: [48, 15],
  THROTTLE_POS: [48, 16],
  ITEM_TIMER_1: [46, 17],
  ITEM_TIMER_2: [46, 18],
}

const RACE: Places<ElementId> = {
  CROSSHAIRS: [24, 9],
  ARTIFICIAL_HORIZON: [25, 5],
  MAIN_BATT_VOLTAGE: [1, 1],
  POWER: [1, 2],
  ESC_TMP: [1, 3],
  G_FORCE: [1, 4],
  GPS_LAP_TIME_CURRENT: [22, 1],
  GPS_LAP_TIME_PREVIOUS: [22, 2],
  GPS_LAP_TIME_BEST3: [22, 3],
  GPS_SATS: [48, 1],
  HOME_DIST: [46, 2],
  FLIGHT_DIST: [46, 3],
  GPS_LAT: [40, 4, 3],
  GPS_LON: [40, 5, 3],
  GPS_SPEED: [11, 9],
  ALTITUDE: [34, 9],
  NUMERICAL_VARIO: [34, 10],
  WARNINGS: [20, 12],
  STICK_OVERLAY_LEFT: [4, 13],
  STICK_OVERLAY_RIGHT: [42, 13],
  EFFICIENCY: [21, 16],
  PILOT_NAME: [22, 18],
}

/** Symbols that Betaflight has but shows only on rare occasions or never. */
const OTHER_SYMBOLS = 'OVER_HOME'

const startScreen = [
  ...picture('betaflight', 'LOGO_START', { x: 14, y: 5, width: 24, height: 4 }),
  ...list(28, 10, ['V2026.12.2']),
  ...list(18, 12, ['MENU:THR MID']),
  ...list(22, 13, ['+ YAW LEFT', '+ PITCH UP']),
]

const coloredText = Object.entries(SEVERITY).flatMap(([name, page], i) => {
  const x = i % 2 === 0 ? 6 : 31
  const y = i < 2 ? 1 : 8

  return [...list(x, y, [name.toUpperCase()], page), ...characterSet(x, y + 1, page)]
})

const plainText = [...list(15, 3, SAMPLE_TEXT), ...characterSet(18, 7)]
const otherSymbols = symbolRows('betaflight', { x: 6, y: 15, width: 41 }, OTHER_SYMBOLS)

export const betaflight: Preview[] = [
  {
    id: 'flight',
    label: 'Flight',
    scene: createScene(
      { elements: placeElements(FLIGHT), settings: DEFAULT_SETTINGS },
      'flight',
      HD_53,
    ),
  },
  {
    id: 'race',
    label: 'Race and units',
    scene: createScene(
      { elements: placeElements(RACE), settings: { ...DEFAULT_SETTINGS, units: 'imperial' } },
      'flight',
      HD_53,
    ),
  },
  { id: 'logo', label: 'Logo', hasLogo: true, scene: stillScene(() => startScreen) },
  {
    id: 'text',
    label: 'Text',
    scene: stillScene((pages) => [
      ...(pages > SEVERITY.critical ? coloredText : plainText),
      ...otherSymbols,
    ]),
  },
]
