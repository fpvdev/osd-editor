import type { CheckSetting, ChoiceSetting, NumberSetting, OsdSettings } from '../osd/model'
import type { Values } from '../values'

import { setting, type ChoiceName, type SettingName } from './file'
import { GOGGLES } from './goggles'

const labels = (...names: string[]) => names.map((label, i) => ({ id: String(i), label }))

const SIDEBARS = labels('Nothing', 'Altitude', 'Speed', 'Distance to home')

const CHOICES: { name: ChoiceName; label: string; options: ChoiceSetting['options'] }[] = [
  { name: 'osd_video_system', label: 'Goggles', options: GOGGLES },
  {
    name: 'osd_units',
    label: 'Units',
    options: labels('Imperial', 'Metric', 'Metric, speed in mph', 'UK', 'Aviation'),
  },
  {
    name: 'osd_crosshairs_style',
    label: 'Crosshair',
    options: labels('Default', 'Aircraft', ...[3, 4, 5, 6, 7, 8].map((number) => `Type ${number}`)),
  },
  { name: 'osd_left_sidebar_scroll', label: 'Left ladder', options: SIDEBARS },
  { name: 'osd_right_sidebar_scroll', label: 'Right ladder', options: SIDEBARS },
  {
    name: 'osd_crsf_lq_format',
    label: 'Link quality',
    options: labels('Quality', 'Mode and quality', 'Quality as 300%'),
  },
]

interface NumberInfo {
  name: SettingName
  label: string
  min: number
  max: number
  /** How many units of the firmware are in one of these. */
  scale?: number
}

const NUMBERS: NumberInfo[] = [
  { name: 'osd_rssi_alarm', label: 'RSSI, %', min: 0, max: 100 },
  { name: 'osd_link_quality_alarm', label: 'Link quality, %', min: 0, max: 100 },
  { name: 'osd_snr_alarm', label: 'Signal to noise, dB', min: -20, max: 30 },
  { name: 'osd_rssi_dbm_alarm', label: 'RSSI, dBm', min: -130, max: 0 },
  { name: 'osd_time_alarm', label: 'Flight time, min', min: 0, max: 600 },
  { name: 'osd_current_alarm', label: 'Current, A', min: 0, max: 255 },
  { name: 'osd_alt_alarm', label: 'Altitude, m', min: 0, max: 10000 },
  { name: 'osd_neg_alt_alarm', label: 'Below home, m', min: 0, max: 10000 },
  { name: 'osd_dist_alarm', label: 'Distance to home, m', min: 0, max: 50000 },
  { name: 'osd_gforce_alarm', label: 'G-force', min: 0, max: 20 },
  { name: 'osd_airspeed_alarm_min', label: 'Lowest airspeed, m/s', min: 0, max: 270, scale: 100 },
  { name: 'osd_airspeed_alarm_max', label: 'Highest airspeed, m/s', min: 0, max: 270, scale: 100 },
  { name: 'osd_esc_temp_alarm_max', label: 'ESC, °C', min: -55, max: 150, scale: 10 },
  { name: 'osd_imu_temp_alarm_max', label: 'Gyro, °C', min: -55, max: 125, scale: 10 },
  { name: 'osd_main_voltage_decimals', label: 'Voltage decimals', min: 1, max: 2 },
  { name: 'osd_decimals_altitude', label: 'Altitude digits', min: 3, max: 5 },
  { name: 'osd_decimals_distance', label: 'Distance digits', min: 3, max: 5 },
  { name: 'osd_mah_precision', label: 'Capacity digits', min: 3, max: 6 },
  { name: 'osd_coordinate_digits', label: 'Coordinate digits', min: 8, max: 11 },
  { name: 'osd_plus_code_digits', label: 'Plus code digits', min: 10, max: 13 },
  { name: 'osd_ahi_max_pitch', label: 'Horizon range, °', min: 10, max: 90 },
  { name: 'osd_horizon_offset', label: 'Horizon offset, rows', min: -2, max: 2 },
  { name: 'osd_sidebar_height', label: 'Ladder height, rows', min: 0, max: 5 },
  { name: 'osd_sidebar_horizontal_offset', label: 'Ladder offset', min: -128, max: 127 },
  { name: 'osd_camera_uptilt', label: 'Camera uptilt, °', min: -40, max: 80 },
  { name: 'osd_camera_fov_h', label: 'Camera width, °', min: 60, max: 150 },
  { name: 'osd_camera_fov_v', label: 'Camera height, °', min: 30, max: 120 },
  { name: 'osd_hud_wp_disp', label: 'Waypoints in the HUD', min: 0, max: 3 },
  { name: 'osd_hud_radar_disp', label: 'Aircraft in the HUD', min: 0, max: 4 },
]

const CHECKS: { name: ChoiceName; label: string }[] = [
  { name: 'osd_hud_homing', label: 'Arrows to home around the crosshair' },
  { name: 'osd_hud_homepoint', label: 'Home point in the HUD' },
  { name: 'osd_sidebar_scroll_arrows', label: 'Arrows on the ladders' },
  { name: 'osd_ahi_reverse_roll', label: 'Inverted roll of the horizon' },
  { name: 'osd_ahi_camera_uptilt_comp', label: 'Horizon follows the camera uptilt' },
  { name: 'osd_estimations_wind_mps', label: 'Wind in meters per second' },
  { name: 'osd_adsb_warning_style', label: 'Details of the nearest aircraft' },
  { name: 'osd_switch_indicators_align_left', label: 'Name of a switch before its symbol' },
  { name: 'osd_pan_servo_indicator_show_degrees', label: 'Degrees of the pan servo' },
  {
    name: 'osd_highlight_djis_missing_font_symbols',
    label: 'Question marks for symbols that Betaflight fonts do not have',
  },
]

export const osdSettings = (values: Values): OsdSettings => ({
  choices: CHOICES.map((info): ChoiceSetting => ({
    ...info,
    value: String(setting(values, info.name)),
    change: (value) => [[info.name, Number(value)]],
  })),
  numbers: NUMBERS.map(({ scale = 1, ...info }): NumberSetting => ({
    ...info,
    value: setting(values, info.name) / scale,
    isInteger: scale === 1,
    change: (value) => [[info.name, Math.round(value * scale)]],
  })),
  checks: CHECKS.map((info): CheckSetting => ({
    ...info,
    value: setting(values, info.name) !== 0,
    change: (isOn) => [[info.name, isOn ? 1 : 0]],
  })),
})
