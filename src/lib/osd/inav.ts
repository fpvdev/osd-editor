import {
  CENTER_X,
  CENTER_Y,
  characterSet,
  compass,
  list,
  picture,
  SAMPLE_TEXT,
  type Element,
  type Profile,
} from './screen'
import { batteryStep, decimal, integer, minutes, type Telemetry } from './telemetry'

const CROSSHAIRS = [
  '{AH_CH_LEFT}{AH_CH_CENTER}{AH_CH_RIGHT}',
  ...[3, 4, 5, 6, 7, 8].map(
    (type) => `{AH_CH_TYPE${type}}{AH_CH_TYPE${type}+1}{AH_CH_TYPE${type}+2}`,
  ),
]

const AIRCRAFT = [0, 1, 2, 3, 4].map((part) => `{AH_CH_AIRCRAFT${part}}`).join('')

const step = (value: number, count: number) => ((Math.floor(value) % count) + count) % count

function sidebars({ altitude, speed, climb }: Telemetry): Element[] {
  const left = `{AH_DECORATION_MIN+${step(speed * 1.5, 6)}}`
  const right = `{AH_DECORATION_MIN+${step(altitude * 1.5, 6)}}`

  const arrow: Element =
    climb > 0
      ? [CENTER_X + 7, CENTER_Y - 4, '{AH_DECORATION_UP}']
      : [CENTER_X + 7, CENTER_Y + 4, '{AH_DECORATION_DOWN}']

  return [
    ...list(CENTER_X - 7, CENTER_Y - 3, Array(7).fill(left)),
    ...list(CENTER_X + 7, CENTER_Y - 3, Array(7).fill(right)),
    [CENTER_X - 6, CENTER_Y, '{AH_RIGHT}'],
    [CENTER_X + 6, CENTER_Y, '{AH_LEFT}'],
    arrow,
  ]
}

function vario({ climb }: Telemetry) {
  const direction = climb < 0 ? 'DOWN' : 'UP'

  return `${decimal(Math.abs(climb), 1, 4)}{MS}{VARIO_${direction}_${Math.abs(climb) > 3 ? 2 : 1}A}`
}

function rollSymbol(roll: number) {
  if (Math.abs(roll) < 0.02) {
    return 'ROLL_LEVEL'
  }

  return roll < 0 ? 'ROLL_LEFT' : 'ROLL_RIGHT'
}

function gaugeSymbol(fill: number) {
  if (fill >= 1) {
    return 'THR_GAUGE_FULL'
  }

  return fill >= 0.5 ? 'THR_GAUGE_HALF' : 'THR_GAUGE_EMPTY'
}

function hud(t: Telemetry): Element[] {
  const level = t.cycle(3) + 1
  const style = t.cycle(CROSSHAIRS.length + 1, 3)
  const isAircraft = style === CROSSHAIRS.length

  return [
    [CENTER_X - (isAircraft ? 2 : 1), CENTER_Y - 3, isAircraft ? AIRCRAFT : CROSSHAIRS[style]],
    [CENTER_X - 4, CENTER_Y - 3, `{HUD_ARROWS_L${level}}`],
    [CENTER_X + 4, CENTER_Y - 3, `{HUD_ARROWS_R${level}}`],
    [CENTER_X, CENTER_Y - 5, `{HUD_ARROWS_U${level}}`],
    [CENTER_X, CENTER_Y - 1, `{HUD_ARROWS_D${level}}`],
    [11, CENTER_Y - 4, `{HUD_CARDINAL+${t.cycle(12, 0.5)}}{HOME}{HUD_SIGNAL_${t.cycle(5)}}`],
    [10, CENTER_Y - 3, `${integer(t.distance, 4)}{DIST_M}`],
    [38, CENTER_Y - 4, `{DECORATION+${t.cycle(8, 0.5)}}A{HUD_SIGNAL_${4 - t.cycle(5)}}`],
    [37, CENTER_Y - 3, `${integer(t.distance / 2, 4)}{DIST_M}`],
  ]
}

export const inav: Profile = {
  horizon: { horizontal: 'AH_H_START', vertical: 'AH_V_START', halfWidth: 5 },
  packedDigits: { trailingDot: 'ZERO_HALF_TRAILING_DOT', leadingDot: 'ZERO_HALF_LEADING_DOT' },
  screens: [
    {
      id: 'flight',
      label: 'Flight',
      hasHorizon: true,
      elements: (t) => [
        [CENTER_X - 1, CENTER_Y, CROSSHAIRS[0]],
        ...sidebars(t),
        compass(t),
        [CENTER_X - 3, 2, `{HEADING}${integer(t.heading, 3)}{DEGREES}`],
        [CENTER_X, 3, `{ARROW_UP+${t.homeArrow}}`],
        ...list(1, 1, [
          `{LQ}${integer(97 + 2 * t.wave(5), 3)}%`,
          `{RSSI}${integer(-67 + 6 * t.wave(7), 3)}{DBM}`,
          `{SNR}${integer(12 + 3 * t.wave(8), 3)}{DB}`,
          '{VTX_POWER}500{MW}',
        ]),
        ...list(-1, 1, [
          '{SAT_L}{SAT_R}14',
          `{HOME}${integer(t.distance)}{DIST_M}`,
          '{TRIP_DIST}8.64{DIST_KM}',
          `{LAT}${decimal(t.latitude, 7)}`,
          `{LON}${decimal(t.longitude, 7)}`,
        ]),
        [14, CENTER_Y, `${integer(t.speed, 3)}{KMH}`],
        [13, CENTER_Y + 1, `{AIR}${integer(t.speed + 5, 3)}{KMH}`],
        [35, CENTER_Y, `${integer(t.altitude, 4)}{ALT_M}`],
        [35, CENTER_Y + 1, vario(t)],
        ...(t.battery < 0.3 && t.blink
          ? []
          : [[CENTER_X - 7, 14, t.battery < 0.3 ? 'BATTERY LOW' : 'TO WP 3/8 (240M)'] as Element]),
        ...list(1, 14, [
          `{ESC_TEMP}${integer(48 + 4 * t.wave(20), 3)}{TEMP_C}`,
          `{${rollSymbol(t.roll)}}${decimal(Math.abs((t.roll * 180) / Math.PI), 1, 4)}`,
          `{${t.pitch < 0 ? 'PITCH_DOWN' : 'PITCH_UP'}}${decimal(Math.abs(t.pitch), 1, 4)}`,
          `{GFORCE}${decimal(t.load, 2)}`,
          `{BATT_FULL+${batteryStep(t)}}${decimal(t.voltage, 1)}{VOLT}`,
        ]),
        [9, 18, `${decimal(t.current, 1, 4)}{AMP}`],
        [15, 18, `${integer(t.drawn, 5)}{MAH}`],
        [22, 18, `${integer(t.current * t.voltage)}{WATT}`],
        [28, 18, '118{MAH_KM_0}{MAH_KM_1}'],
        ...list(-1, 14, [
          `{WIND_HORIZONTAL}{DECORATION+${t.cycle(8, 2)}} 12{KMH}`,
          'CRUZ',
          `{AUTO_THR0}{AUTO_THR1}${integer(t.throttle, 3)}%`,
          `{CLOCK}${minutes(Math.floor(t.clock / 60))}`,
          `{FLY_M}${minutes(t.flightTime)}`,
        ]),
      ],
    },
    {
      id: 'navigation',
      label: 'Navigation',
      elements: (t) => [
        ...list(2, 1, [
          `{AZIMUTH}${integer((t.heading + 180) % 360, 3)}{DEGREES}`,
          `{GROUND_COURSE}${integer(t.heading, 3)}{DEGREES}`,
          '{HDP_L}{HDP_R}0.8',
          '{HOME_NEAR}{HOME}',
          `{HOME_DIST}${integer(t.distance, 4)}{M}`,
          '{SCALE}200{M}',
          '{WAYPOINT}3/8',
          `{CROSS_TRACK_ERROR}${integer(12 + 9 * t.wave(9), 3)}{M}`,
          `{TERRAIN_FOLLOWING}${integer(t.altitude, 3)}{ALT_M}`,
          `{ALT}${integer(t.altitude, 3)}{M}`,
          '{MIN_GROUND_SPEED}35{KMH}',
          `{WIND_VERTICAL}${decimal(1.8 + t.wave(9), 1)}{MS}`,
        ]),
        ...list(20, 1, [
          `{GLIDESLOPE}${decimal(11.2 + 2 * t.wave(9), 1)}`,
          '{GLIDE_DIST}4.62{KM}',
          '{GLIDE_MINS}03:20',
          `{FLIGHT_MINS_REMAINING}${minutes(900 - (t.flightTime % 600))}`,
          '{FLIGHT_HOURS_REMAINING}01:12',
          '{FLIGHT_DIST_REMAINING}18.4{KM}',
          '{ODOMETER}1284{KM}',
          '{ON_M}08:31',
          '{ON_H}01:08',
          '{FLY_H}01:02',
          `{THR}${integer(t.throttle, 3)}%`,
          '{MAX}128{KMH}',
        ]),
        ...list(38, 1, [
          '{RSSI}99%',
          '{2RSS}98%',
          '{RX_BAND}2.4G',
          '{RX_MODE}150HZ',
          '{ADSB}2',
          `{BLACKBOX}${integer(t.flightTime)}`,
          '{PROFILE}2',
          'GEAR{SWITCH_INDICATOR_LOW}',
          'MODE{SWITCH_INDICATOR_MID}',
          'CAM {SWITCH_INDICATOR_HIGH}',
          `ARM {SWITCH_INDICATOR_LOW+${t.cycle(3)}}`,
        ]),
        [
          15,
          16,
          Array.from({ length: 23 }, (_, i) =>
            i === t.cycle(23, 0.4) ? '{TELEMETRY_1}' : '{TELEMETRY_0}',
          ).join(''),
        ],
        ...(t.blink ? [] : [[CENTER_X - 8, 18, '{ALERT} GEOZONE AHEAD'] as Element]),
      ],
    },
    {
      id: 'power',
      label: 'Power and units',
      elements: (t) => [
        ...list(2, 1, [
          `${decimal(t.drawn / 1000, 2)}{AH}`,
          '1.18{AH_KM}',
          '1.90{AH_MI}',
          '2.18{AH_NM}',
          '118{MAH_KM_0}{MAH_KM_1}',
          '190{MAH_MI_0}{MAH_MI_1}',
          '218{MAH_NM_0}{MAH_NM_1}',
          '3.2{AH_V_M_0}{AH_V_M_1}',
          '1.1{AH_V_FT_0}{AH_V_FT_1}',
          `${decimal(t.drawn * 0.0148, 1)}{WH}`,
          '12.4{WH_KM}',
          '19.9{WH_MI}',
          '22.9{WH_NM}',
          '1.24{KILOWATT}',
          '25{MW}',
          '18{MILLIOHM}',
          `${decimal(8.4 + t.wave(5), 1)}K{RPM}`,
        ]),
        ...list(15, 1, [
          `${integer(t.speed * 0.62, 3)}{MPH}`,
          `${integer(t.speed * 0.54, 3)}{KT}`,
          `${integer(t.speed / 3.6, 3)}{MS}`,
          `${integer(t.speed * 0.91, 3)}{FTS}`,
          `${integer(Math.abs(t.climb) * 2, 3)}{100FTM}`,
          `${integer(t.speed + 2, 3)}{3D_KMH}`,
          `${integer(t.speed * 0.64, 3)}{3D_MPH}`,
          `${integer(t.speed * 0.56, 3)}{3D_KT}`,
          `${integer(t.altitude * 3.28, 3)}{ALT_FT}`,
          '1.2{ALT_KFT}',
          '1.4{ALT_KM}',
          ' 45{M}',
          '148{FT}',
          '3.4{KM}',
          '2.1{MI}',
          '1.8{NM}',
        ]),
        ...list(27, 1, [
          `${integer(t.distance * 3.28, 4)}{DIST_FT}`,
          '0.8{DIST_MI}',
          '0.7{DIST_NM}',
          '1.3{DIST_KM}',
          '',
          '{GFORCE_X}0.12',
          '{GFORCE_Y}0.34',
          `{GFORCE_Z}${decimal(t.load, 2)}`,
        ]),
        ...list(39, 1, [
          '{BARO_TEMP} 21{TEMP_C}',
          '{IMU_TEMP} 38{TEMP_C}',
          `{ESC_TEMP}${integer(118 + 9 * t.wave(20))}{TEMP_F}`,
          ...[0, 2, 3, 4, 5].map(
            (sensor) => `{TEMP_SENSOR_FIRST+${sensor}} ${24 + sensor}{TEMP_C}`,
          ),
        ]),
        ...list(
          48,
          12,
          Array.from({ length: 5 }, (_, i) => `{${gaugeSymbol(t.throttle / 20 - (4 - i))}}`),
        ),
        [27, 11, Array.from({ length: 7 }, (_, i) => `{BATT_FULL+${i}}`).join(' ')],
        [27, 13, '{ROLL_LEFT} {ROLL_LEVEL} {ROLL_RIGHT} {PITCH_UP} {PITCH_DOWN}'],
        [47, 17, `{THR}${integer(t.throttle, 3)}`],
      ],
    },
    {
      id: 'hud',
      label: 'HUD',
      hasHorizon: true,
      elements: (t) => [
        ...hud(t),
        ...CROSSHAIRS.map((crosshair, i): Element => [2 + i * 6, 13, crosshair]),
        [44, 13, AIRCRAFT],
        [2, 15, Array.from({ length: 12 }, (_, i) => `{HUD_CARDINAL+${i}}`).join(' ')],
        [29, 15, Array.from({ length: 5 }, (_, i) => `{HUD_SIGNAL_${i}}`).join(' ')],
        [42, 15, `{SERVO_PAN_IS_${['CENTRED', 'OFFSET_L', 'CENTRED', 'OFFSET_R'][t.cycle(4)]}}`],
        [2, 17, Array.from({ length: 16 }, (_, i) => `{ARROW_UP+${i}}`).join(' ')],
        [36, 17, Array.from({ length: 8 }, (_, i) => `{DECORATION+${i}}`).join(' ')],
      ],
    },
    {
      id: 'text',
      label: 'Logo and text',
      hasLogo: true,
      elements: () => [
        ...picture(10, 1, 'LOGO_START', 10, 4),
        ...picture(33, 1, 'PILOT_LOGO_LRG_START', 10, 4),
        [CENTER_X - 1, 3, '{PILOT_LOGO_SML_L}{PILOT_LOGO_SML_C}{PILOT_LOGO_SML_R}'],
        ...list(15, 7, SAMPLE_TEXT),
        ...characterSet(18, 10),
        [11, 16, '0.0 1.1 2.2 3.3 4.4 5.5 6.6 7.7 8.8 9.9'],
      ],
    },
  ],
}
