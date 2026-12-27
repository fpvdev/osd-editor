import { countCommands, readCommands, writeCommands } from '../cli'
import type { ValueFormat, Values } from '../values'

import { ELEMENT_IDS } from './elements'
import firmware from './firmware.json'

export const LAYOUTS = [0, 1, 2, 3]

const OFF_ON = ['OFF', 'ON']
const SIDEBAR_SCROLLS = ['NONE', 'ALTITUDE', 'SPEED', 'HOME_DISTANCE']

/** Settings that have names for their values. */
export const CHOICES = {
  osd_video_system: [
    ...['AUTO', 'PAL', 'NTSC', 'HDZERO', 'DJIWTF', 'AVATAR'],
    ...['BF43COMPAT', 'BFHDCOMPAT', 'DJI_NATIVE'],
  ],
  osd_units: ['IMPERIAL', 'METRIC', 'METRIC_MPH', 'UK', 'GA'],
  osd_crosshairs_style: [
    ...['DEFAULT', 'AIRCRAFT', 'TYPE3', 'TYPE4', 'TYPE5', 'TYPE6', 'TYPE7', 'TYPE8'],
  ],
  osd_crsf_lq_format: ['TYPE1', 'TYPE2', 'TYPE3'],
  osd_left_sidebar_scroll: SIDEBAR_SCROLLS,
  osd_right_sidebar_scroll: SIDEBAR_SCROLLS,
  osd_plus_code_short: ['0', '2', '4', '6'],
  osd_adsb_warning_style: ['COMPACT', 'EXTENDED'],
  osd_temp_label_align: ['LEFT', 'RIGHT'],
  osd_highlight_djis_missing_font_symbols: OFF_ON,
  osd_ahi_reverse_roll: OFF_ON,
  osd_ahi_camera_uptilt_comp: OFF_ON,
  osd_hud_homing: OFF_ON,
  osd_hud_homepoint: OFF_ON,
  osd_sidebar_scroll_arrows: OFF_ON,
  osd_estimations_wind_mps: OFF_ON,
  osd_pan_servo_indicator_show_degrees: OFF_ON,
  osd_switch_indicators_align_left: OFF_ON,
}

/** What INAV uses until the setting is changed. Dumps with only the changes leave it out. */
const INITIAL = {
  osd_video_system: 0,
  osd_units: 1,
  osd_crosshairs_style: 0,
  osd_crsf_lq_format: 0,
  osd_left_sidebar_scroll: 0,
  osd_right_sidebar_scroll: 0,
  osd_plus_code_short: 0,
  osd_adsb_warning_style: 0,
  osd_temp_label_align: 0,
  osd_highlight_djis_missing_font_symbols: 1,
  osd_ahi_reverse_roll: 0,
  osd_ahi_camera_uptilt_comp: 0,
  osd_hud_homing: 0,
  osd_hud_homepoint: 0,
  osd_sidebar_scroll_arrows: 0,
  osd_estimations_wind_mps: 0,
  osd_pan_servo_indicator_show_degrees: 0,
  osd_switch_indicators_align_left: 1,
  osd_rssi_alarm: 20,
  osd_time_alarm: 10,
  osd_alt_alarm: 100,
  osd_neg_alt_alarm: 5,
  osd_dist_alarm: 1000,
  osd_current_alarm: 0,
  osd_gforce_alarm: 5,
  osd_gforce_axis_alarm_min: -5,
  osd_gforce_axis_alarm_max: 5,
  osd_airspeed_alarm_min: 0,
  osd_airspeed_alarm_max: 0,
  osd_link_quality_alarm: 70,
  osd_snr_alarm: 4,
  osd_rssi_dbm_alarm: 0,
  osd_imu_temp_alarm_min: -200,
  osd_imu_temp_alarm_max: 600,
  osd_baro_temp_alarm_min: -200,
  osd_baro_temp_alarm_max: 600,
  osd_esc_temp_alarm_min: -200,
  osd_esc_temp_alarm_max: 900,
  osd_main_voltage_decimals: 1,
  osd_decimals_altitude: 3,
  osd_decimals_distance: 3,
  osd_coordinate_digits: 9,
  osd_mah_precision: 4,
  osd_esc_rpm_precision: 3,
  osd_plus_code_digits: 11,
  osd_hud_radar_disp: 0,
  osd_hud_wp_disp: 0,
  osd_hud_radar_range_min: 3,
  osd_hud_radar_range_max: 4000,
  osd_hud_margin_h: 3,
  osd_hud_margin_v: 3,
  osd_adsb_distance_warning: 20000,
  osd_adsb_distance_alert: 3000,
  osd_camera_fov_h: 135,
  osd_camera_fov_v: 85,
  osd_camera_uptilt: 0,
  osd_ahi_max_pitch: 20,
  osd_horizon_offset: 0,
  osd_sidebar_height: 3,
  osd_sidebar_horizontal_offset: 0,
  battery_capacity: 0,
  limit_cont_current: 0,
  limit_cont_power: 0,
  nav_min_rth_distance: 500,
}

export type SettingName = keyof typeof INITIAL
export type ChoiceName = keyof typeof CHOICES

export const setting = (values: Values, name: SettingName) => values.get(name) ?? INITIAL[name]

const choicesOf = (name: string): string[] | undefined => CHOICES[name as ChoiceName]

const VISIBLE = 0x2000

export const layoutName = (layout: number, item: number) => `osd_layout ${layout} ${item}`

const LAYOUT_NAME = /^osd_layout (\d+) (\d+)$/

/** The layout and the element of a value, or null when it is something else. */
export function readLayoutName(name: string) {
  const [, layout, item] = LAYOUT_NAME.exec(name) ?? []

  return item ? { layout: Number(layout), item: Number(item) } : null
}

/** INAV keeps the position and whether the element is on in one number. */
export const packPosition = (x: number, y: number, isVisible: boolean) =>
  x | (y << 6) | (isVisible ? VISIBLE : 0)

export const unpackPosition = (value: number) => ({
  x: value & 0x3f,
  y: (value >> 6) & 0x3f,
  isEnabled: (value & VISIBLE) !== 0,
})

function readValue(name: string, text: string) {
  if (LAYOUT_NAME.test(name)) {
    const [x, y, visibility] = text.split(/\s+/)

    return packPosition(Number(x), Number(y), visibility?.toUpperCase() === 'V')
  }

  const choices = choicesOf(name)

  return choices ? choices.indexOf(text.toUpperCase()) : Number(text)
}

export function valueText(name: string, value: number) {
  if (LAYOUT_NAME.test(name)) {
    const { x, y, isEnabled } = unpackPosition(value)

    return `${x} ${y} ${isEnabled ? 'V' : 'H'}`
  }

  return choicesOf(name)?.[value] ?? String(value)
}

function initialValues() {
  const values = new Map<string, number>(Object.entries(INITIAL))

  for (const layout of LAYOUTS) {
    ELEMENT_IDS.forEach((_, item) => {
      const { x, y, isEnabled } = unpackPosition(firmware.layout[item])

      values.set(layoutName(layout, item), packPosition(x, y, isEnabled && layout === 0))
    })
  }

  return values
}

function parse(source: string): Values {
  const values = initialValues()

  for (const [name, text] of readCommands(source)) {
    const value = values.has(name) ? readValue(name, text) : NaN

    if (Number.isFinite(value) && !(choicesOf(name) && value < 0)) {
      values.set(name, value)
    }
  }

  return values
}

export const INAV_FORMAT: ValueFormat = {
  parse,
  write: (source, changes, filter) =>
    writeCommands(
      source,
      new Map([...changes].map(([name, value]) => [name, valueText(name, value)])),
      filter,
    ),
  count: countCommands,
}

export const isOsdSetting = (name: string) => name.startsWith('osd_')
