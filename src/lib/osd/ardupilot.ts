import {
  CENTER_X,
  CENTER_Y,
  characterSet,
  compass,
  list,
  SAMPLE_TEXT,
  type Element,
  type Profile,
} from './screen'
import { batteryStep, decimal, integer, minutes, type Telemetry } from './telemetry'

const LADDER = 'ABCDEFGEFGEFGEFHIJ'
const LADDER_INTERVAL = 10

/** The middle row is left to the current value. */
function ladder(x: number, value: number): Element[] {
  const first = Math.floor(((value % LADDER_INTERVAL) / LADDER_INTERVAL) * LADDER.length)

  return Array.from({ length: 7 }, (_, i): Element => {
    const sector = LADDER[(first + i * 12) % LADDER.length]

    return [x, CENTER_Y - 3 + i, `{SIDEBAR_${sector}}`]
  }).filter(([, y]) => y !== CENTER_Y)
}

const CROSSHAIR: Element = [
  CENTER_X - 1,
  CENTER_Y,
  '{AH_CENTER_LINE_LEFT}{AH_CENTER}{AH_CENTER_LINE_RIGHT}',
]

function verticalSpeed(climb: number, value: string) {
  const direction = climb < 0 ? 'DOWN' : 'UP'

  return `{${Math.abs(climb) > 3 ? `${direction}_${direction}` : direction}}${value}`
}

function rollSymbol(roll: number) {
  if (Math.abs(roll) < 0.02) {
    return 'ROLL0'
  }

  return roll < 0 ? 'ROLLL' : 'ROLLR'
}

function pitchSymbol(pitch: number) {
  if (Math.abs(pitch) < 0.5) {
    return 'PTCH0'
  }

  return pitch < 0 ? 'PTCHDWN' : 'PTCHUP'
}

const attitude = (t: Telemetry) => [
  `{${rollSymbol(t.roll)}}${integer(Math.abs((t.roll * 180) / Math.PI), 3)}{DEGR}`,
  `{${pitchSymbol(t.pitch)}}${integer(Math.abs(t.pitch), 3)}{DEGR}`,
]

export const ardupilot: Profile = {
  horizon: { horizontal: 'AH_H_START', vertical: 'AH_V_START', halfWidth: 4 },
  packedDigits: { trailingDot: 'DIG_OFS_1', leadingDot: 'DIG_OFS_2' },
  screens: [
    {
      id: 'flight',
      label: 'Flight',
      hasHorizon: true,
      elements: (t) => [
        CROSSHAIR,
        ...ladder(CENTER_X - 6, t.speed),
        ...ladder(CENTER_X + 6, t.altitude),
        [CENTER_X - 10, CENTER_Y, `${integer(t.speed, 3)}{KMH}{SIDEBAR_R_ARROW}`],
        [CENTER_X + 6, CENTER_Y, `{SIDEBAR_L_ARROW}${integer(t.altitude)}{ALT_M}`],
        compass(t),
        [CENTER_X - 2, 2, `${integer(t.heading, 3)}{DEGR}`],
        ...list(1, 1, [
          `{RSSI}${integer(96 + 3 * t.wave(7))}`,
          `{LQ}${integer(97 + 2 * t.wave(5))}`,
          `{SNR}${integer(12 + 3 * t.wave(8), 3)}{DB}`,
          `{ANT}${t.cycle(2, 4) + 1}`,
        ]),
        ...list(-1, 1, [
          '{SAT_L}{SAT_R}14',
          '{HDOP_L}{HDOP_R}0.72',
          `{HOME}{ARROW_START+${t.homeArrow}}${integer(t.distance, 4)}{M}`,
          `{GPS_LAT}${decimal(t.latitude, 7)}`,
          `{GPS_LONG}${decimal(t.longitude, 7)}`,
        ]),
        [6, CENTER_Y - 1, `{ASPD}${integer(t.speed + 5, 3)}{KMH}`],
        [6, CENTER_Y + 1, `{GSPD}{ARROW_START}${integer(t.speed, 3)}{KMH}`],
        [40, CENTER_Y - 1, verticalSpeed(t.climb, `${decimal(Math.abs(t.climb), 1)}{MS}`)],
        [40, CENTER_Y + 1, `${integer(t.altitude - 4)}{ALT_M}{TERALT}`],
        ...(t.battery < 0.3 && t.blink
          ? []
          : [[CENTER_X - 7, 14, t.battery < 0.3 ? 'LOW BATTERY' : 'MISSION: 3 WP'] as Element]),
        ...list(1, 14, [
          `{WPNO} 3{ARROW_START+${t.cycle(16, 2)}}`,
          `{WSPD}{ARROW_START+${t.cycle(16, 3)}} 12{KMH}`,
          ...attitude(t),
          `{BATT_FULL+${batteryStep(t)}}${decimal(t.voltage, 1)}{VOLT}`,
        ]),
        [9, 18, `${decimal(t.current, 1, 4)}{AMP}`],
        [15, 18, `${integer(t.drawn, 4)}{MAH}`],
        [22, 18, '{EFF}118{MAH}'],
        [29, 18, `${decimal(2.4 + 0.3 * t.wave(5), 1)}{KILO}{RPM}`],
        ...list(-1, 14, [
          '{FENCE_ENABLED}',
          'AUTO{ARMED}',
          `${integer(t.throttle, 3)}{PCNT}`,
          `{CLK}${minutes(Math.floor(t.clock / 60))}`,
          `{FLY} ${minutes(t.flightTime)}`,
        ]),
      ],
    },
    {
      id: 'status',
      label: 'Status and units',
      hasHorizon: true,
      elements: (t) => [
        CROSSHAIR,
        ...list(1, 1, [
          `{BATT_UNKNOWN}${decimal(t.voltage, 1)}{VOLT}`,
          `${decimal(t.drawn / 1000, 2)}{AH}`,
          `${decimal(t.drawn * 0.0148, 1)}{WH}`,
          '1.24{WATT}',
          '500{MW}',
          `{RSSI}${integer(-67 + 6 * t.wave(7), 4)}{DBM}`,
        ]),
        ...list(-1, 1, [
          `{WPDIR}{ARROW_START+${t.homeArrow}}`,
          '{WPDST}1.2{NM}',
          `{XERR}${integer(12 + 9 * t.wave(9))}{FT}`,
          '{DIST}8.6{MI}',
          '{RADIUS}2.4{KM}',
          `{RNGFD}${decimal(4.2 + 2 * t.wave(9), 1)}{M}`,
        ]),
        [CENTER_X - 3, 1, `{HEADING}${integer(t.heading, 3)}{DEGR}`],
        [CENTER_X - 8, CENTER_Y, '{ARROW_LEFT}'],
        [CENTER_X + 8, CENTER_Y, '{ARROW_RIGHT}'],
        ...list(5, CENTER_Y - 1, [
          `{ASPD}${integer(t.speed * 0.62, 3)}{MPH}`,
          `{GSPD}${integer(t.speed * 0.54, 3)}{KN}`,
          `{WIND}${integer(9 + 3 * t.wave(9), 3)}{FS}`,
        ]),
        ...list(39, CENTER_Y - 1, [
          `${integer(t.altitude * 3.28, 4)}{ALT_FT}`,
          verticalSpeed(t.climb, `${integer(Math.abs(t.climb) * 197, 4)}{FTMIN}`),
          `{VSPD}${integer(Math.abs(t.climb * 3.28), 3)}{FTSEC}`,
        ]),
        ...list(1, 14, [
          `{FLAP}${integer(50 + 50 * t.wave(11), 3)}{PCNT}`,
          `{G}${decimal(t.load, 1)}`,
          `{DPS}${integer(80 * Math.abs(t.wave(6)), 3)}`,
          `{ROLL}${integer(62, 3)}{DEGR}`,
          `{PITCH}${integer(5, 3)}{DEGR}`,
        ]),
        ...list(-1, 14, [
          ` 48{DEGREES_C}`,
          `118{DEGREES_F}`,
          '{FENCE_DISABLED}',
          'MANU{DISARMED}',
          `{FLY} ${minutes(t.flightTime)}`,
        ]),
        ...(t.blink ? [] : [[CENTER_X - 9, 14, 'PREARM: GPS 1 NO FIX'] as Element]),
        [CENTER_X - 7, 17, '{ROLLL} {ROLL0} {ROLLR} {PTCHUP} {PTCH0} {PTCHDWN}'],
      ],
    },
    {
      id: 'text',
      label: 'Text',
      elements: () => [
        ...list(15, 3, SAMPLE_TEXT),
        ...characterSet(18, 7),
        [11, 13, '0.0 1.1 2.2 3.3 4.4 5.5 6.6 7.7 8.8 9.9'],
      ],
    },
  ],
}
