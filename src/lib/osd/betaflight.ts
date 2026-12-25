import {
  CENTER_X,
  CENTER_Y,
  characterSet,
  compass,
  list,
  picture,
  SAMPLE_TEXT,
  SEVERITY,
  type Element,
  type Profile,
} from './screen'
import { batteryStep, decimal, integer, minutes, type Telemetry } from './telemetry'

const BAR_CELLS = 11

function batteryBar({ battery }: Telemetry) {
  const halves = Math.ceil(battery * BAR_CELLS * 2)
  const full = Math.floor(halves / 2)

  const cells: string[] = Array.from({ length: BAR_CELLS }, (_, i) =>
    i < full ? '{PB_FULL}' : '{PB_EMPTY}',
  )

  if (halves % 2 === 1) {
    cells[full] = '{PB_HALF}'
  } else if (full > 0 && full < BAR_CELLS) {
    cells[full] = '{PB_END}'
  }

  return `{PB_START}${cells.join('')}{PB_CLOSE}`
}

function batteryWarning({ battery, blink }: Telemetry): Element[] {
  if (blink || battery > 0.35) {
    return []
  }

  return battery > 0.12
    ? [[CENTER_X - 5, 13, 'LOW BATTERY', SEVERITY.warning]]
    : [[CENTER_X - 4, 13, 'LAND NOW', SEVERITY.critical]]
}

/** Stick positions run from 0 to 1. Each row has a high, middle and low sprite. */
function sticks(x: number, y: number, horizontal: number, vertical: number): Element[] {
  const line = '{STICK_OVERLAY_HORIZONTAL}'.repeat(3)
  const step = Math.min(14, Math.floor((1 - vertical) * 15))

  return [
    ...list(x + 3, y, Array(5).fill('{STICK_OVERLAY_VERTICAL}')),
    [x, y + 2, `${line}{STICK_OVERLAY_CENTER}${line}`],
    [
      x + Math.min(6, Math.floor(horizontal * 7)),
      y + Math.floor(step / 3),
      `{STICK_OVERLAY_SPRITE_HIGH+${step % 3}}`,
    ],
  ]
}

const homeArrow = (t: Telemetry) => `{ARROW_SOUTH+${(24 - t.homeArrow) % 16}}`

export const betaflight: Profile = {
  horizon: { horizontal: 'AH_BAR9_0', halfWidth: 4 },
  screens: [
    {
      id: 'flight',
      label: 'Flight',
      hasHorizon: true,
      elements: (t) => [
        [CENTER_X - 1, CENTER_Y, '{AH_CENTER_LINE}{AH_CENTER}{AH_CENTER_LINE_RIGHT}'],
        ...list(CENTER_X - 7, CENTER_Y - 3, Array(7).fill('{AH_DECORATION}')),
        ...list(CENTER_X + 7, CENTER_Y - 3, Array(7).fill('{AH_DECORATION}')),
        [CENTER_X - 6, CENTER_Y, '{AH_LEFT}'],
        [CENTER_X + 6, CENTER_Y, '{AH_RIGHT}'],
        compass(t),
        [CENTER_X, 2, homeArrow(t)],
        ...list(1, 1, [
          `{LINK_QUALITY}2:${integer(97 + 2 * t.wave(5))}`,
          `{RSSI}${integer(-67 + 6 * t.wave(7), 3)}`,
        ]),
        ...list(-1, 1, [
          '{SAT_L}{SAT_R}14',
          `{HOMEFLAG}${integer(t.distance)}{M}`,
          '{TOTAL_DISTANCE}1.86{KM}',
          `{LAT}${decimal(t.latitude, 7)}`,
          `{LON}${decimal(t.longitude, 7)}`,
        ]),
        [12, CENTER_Y, `{SPEED}${integer(t.speed, 3)}{KPH}`],
        [35, CENTER_Y, `{ALTITUDE}${decimal(t.altitude, 1)}{M}`],
        ...batteryWarning(t),
        ...list(1, 14, [
          `C{TEMPERATURE}${integer(48 + 4 * t.wave(20), 3)}{C}`,
          `{ROLL}${decimal((t.roll * 180) / Math.PI, 1, 5)}`,
          `{PITCH}${decimal(t.pitch, 1, 5)}`,
          `{BATT_FULL+${batteryStep(t)}}${decimal(t.voltage / 4, 2)}{VOLT}`,
          `{BATT_FULL+${batteryStep(t)}}${decimal(t.voltage, 1)}{VOLT}`,
        ]),
        [10, 18, `${decimal(t.current, 2, 5)}{AMP}`],
        [18, 18, `${integer(t.drawn, 4)}{MAH}`],
        [CENTER_X - 6, 17, batteryBar(t)],
        [28, 18, 'HELLO FPV'],
        ...list(-1, 14, [
          '{BBLOG}12',
          'ACRO',
          `{THR}${integer(t.throttle, 3)}`,
          `{ON_M}${minutes(t.flightTime + 147)}`,
          `{FLY_M}${minutes(t.flightTime)}`,
        ]),
      ],
    },
    {
      id: 'race',
      label: 'Race and units',
      hasHorizon: true,
      elements: (t) => [
        [CENTER_X, CENTER_Y, '{AH_CENTER}'],
        ...list(1, 1, [
          `{MAIN_BATT}${decimal(t.voltage, 1)}{VOLT}`,
          `${integer(t.current * t.voltage)}{WATT}`,
          `E{TEMPERATURE}${integer(118 + 9 * t.wave(20), 4)}{F}`,
          `G${decimal(t.load, 1)}`,
        ]),
        [CENTER_X - 6, 1, `{TOTAL_DISTANCE}${minutes(t.flightTime % 40)}.418`],
        [CENTER_X - 6, 2, '{PREV_LAP_TIME}00:32.418'],
        [CENTER_X - 6, 3, '{CHECKERED_FLAG}01:38.902'],
        ...list(-1, 1, [
          '{SAT_L}{SAT_R}14',
          t.cycle(6) === 0 ? '{HOMEFLAG}{OVER_HOME}' : `{HOMEFLAG}${homeArrow(t)}0.26{MILES}`,
          `{LAT}47{STICK_OVERLAY_SPRITE_HIGH}22{GPS_MINUTE}36.8{GPS_SECOND}N`,
          `{LON}8{STICK_OVERLAY_SPRITE_HIGH}32{GPS_MINUTE}30.2{GPS_SECOND}E`,
        ]),
        ...list(9, CENTER_Y - 1, [
          `{SPEED}${integer(t.speed * 0.62, 3)}{MPH}`,
          `{SPEED}${integer(t.speed / 3.6, 3)}{MPS}`,
        ]),
        ...list(36, CENTER_Y - 1, [
          `{ALTITUDE}${integer(t.altitude * 3.28)}{FT}`,
          `{${t.climb < 0 ? 'ARROW_SMALL_DOWN' : 'ARROW_SMALL_UP'}}${decimal(Math.abs(t.climb * 3.28), 1)}{FTPS}`,
        ]),
        ...sticks(4, 13, 0.5 + 0.45 * t.wave(5), t.throttle / 100),
        ...sticks(42, 13, 0.5 + 0.45 * t.wave(6), 0.5 + 0.48 * t.wave(4)),
        [CENTER_X - 5, 15, '3 LAPS TO GO'],
      ],
    },
    {
      id: 'logo',
      label: 'Logo',
      hasLogo: true,
      elements: (t) => [
        ...picture(CENTER_X - 12, 5, 'LOGO_START', 24, 4),
        [CENTER_X - 9, 11, 'MENU: THR MID'],
        [CENTER_X - 3, 12, '+ YAW LEFT'],
        [CENTER_X - 3, 13, '+ PITCH UP'],
        ...(t.blink ? [] : [[CENTER_X - 4, 16, 'DISARMED'] as Element]),
      ],
    },
    {
      id: 'text',
      label: 'Text',
      elements: (_, pages) => {
        if (pages <= SEVERITY.critical) {
          return [...list(15, 4, SAMPLE_TEXT), ...characterSet(18, 8)]
        }

        return Object.entries(SEVERITY).flatMap(([name, page], i): Element[] => {
          const x = i % 2 === 0 ? 6 : 31
          const y = i < 2 ? 3 : 11

          return [[x, y, name.toUpperCase(), page], ...characterSet(x, y + 2, page)]
        })
      },
    },
  ],
}
