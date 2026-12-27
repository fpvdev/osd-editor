import { readCommands } from '../cli'
import type { Values } from '../values'

import { setting, type SettingName } from './file'
import type { Readings } from './readings'
import {
  DEFAULT_SETTINGS,
  NO_SENSOR,
  type CustomElement,
  type Settings,
  type SidebarScroll,
  type TemperatureSensor,
  type Units,
} from './settings'

const UNITS: Units[] = ['imperial', 'metric', 'metric-mph', 'uk', 'aviation']
const SCROLLS: SidebarScroll[] = ['none', 'altitude', 'speed', 'home-distance']
const LINK_QUALITY_FORMATS = [1, 2, 3] as const

const SWITCHES = ['zero', 'one', 'two', 'three']

/** Values of osd_video_system. */
export const VIDEO_SYSTEM = {
  automatic: 0,
  pal: 1,
  ntsc: 2,
  hdzero: 3,
  wtfos: 4,
  avatar: 5,
  betaflightSd: 6,
  betaflightHd: 7,
  dji: 8,
}

/** The parts of a dump that are texts and lists. They are shown, but not changed here. */
export interface FileTexts {
  switchNames: string[]
  temperatureSensors: TemperatureSensor[]
  customElements: CustomElement[]
  /** What the preview shows instead of the sample flight. */
  readings: Partial<Readings>
}

function readSensor(line: string | undefined): TemperatureSensor {
  const [, , min, max, symbol, label = ''] = line?.split(/\s+/) ?? []

  return symbol
    ? { min: Number(min), max: Number(max), symbol: Number(symbol), label: label.toUpperCase() }
    : NO_SENSOR
}

function readCustomElement(line: string | undefined): CustomElement {
  const numbers = line?.split('"')[0].trim().split(/\s+/).map(Number) ?? []
  const pairs = [0, 2, 4, 6].map((i) => ({ type: numbers[i] ?? 0, value: numbers[i + 1] ?? 0 }))

  return {
    parts: pairs.slice(0, 3),
    visibility: pairs[3],
    text: line?.split('"')[1] ?? '',
  }
}

export function readTexts(source: string): FileTexts {
  const texts = readCommands(source)
  const craftName = texts.get('name')
  const pilotName = texts.get('pilot_name')
  const platform = texts.get('platform_type')

  return {
    switchNames: SWITCHES.map(
      (number, i) =>
        texts.get(`osd_switch_indicator_${number}_name`) ?? DEFAULT_SETTINGS.switchNames[i],
    ),
    temperatureSensors: DEFAULT_SETTINGS.temperatureSensors.map((_, i) =>
      readSensor(texts.get(`temp_sensor ${i}`)),
    ),
    customElements: Array.from({ length: 8 }, (_, i) =>
      readCustomElement(texts.get(`osd_custom_elements ${i}`)),
    ),
    readings: {
      ...(craftName && { craftName }),
      ...(pilotName && { pilotName }),
      ...(platform && { isAirplane: platform === 'AIRPLANE' }),
    },
  }
}

function symbolsOf(system: number): Settings['symbols'] {
  if (system === VIDEO_SYSTEM.dji) {
    return 'dji'
  }

  return system === VIDEO_SYSTEM.betaflightSd || system === VIDEO_SYSTEM.betaflightHd
    ? 'betaflight'
    : 'inav'
}

export function settingsOf(values: Values, texts: FileTexts): Settings {
  const read = (name: SettingName) => setting(values, name)
  const isOn = (name: SettingName) => read(name) !== 0

  return {
    units: UNITS[read('osd_units')],
    symbols: symbolsOf(read('osd_video_system')),
    hasMissingMarks: isOn('osd_highlight_djis_missing_font_symbols'),
    rssiAlarm: read('osd_rssi_alarm'),
    timeAlarm: read('osd_time_alarm'),
    altitudeAlarm: read('osd_alt_alarm'),
    negativeAltitudeAlarm: read('osd_neg_alt_alarm'),
    distanceAlarm: read('osd_dist_alarm'),
    currentAlarm: read('osd_current_alarm'),
    gForceAlarm: read('osd_gforce_alarm'),
    minAxisGForce: read('osd_gforce_axis_alarm_min'),
    maxAxisGForce: read('osd_gforce_axis_alarm_max'),
    minAirspeed: read('osd_airspeed_alarm_min'),
    maxAirspeed: read('osd_airspeed_alarm_max'),
    linkQualityAlarm: read('osd_link_quality_alarm'),
    signalToNoiseAlarm: read('osd_snr_alarm'),
    rssiDbmAlarm: read('osd_rssi_dbm_alarm'),
    temperature: { min: read('osd_imu_temp_alarm_min'), max: read('osd_imu_temp_alarm_max') },
    barometerTemperature: {
      min: read('osd_baro_temp_alarm_min'),
      max: read('osd_baro_temp_alarm_max'),
    },
    escTemperature: { min: read('osd_esc_temp_alarm_min'), max: read('osd_esc_temp_alarm_max') },
    crosshair: read('osd_crosshairs_style') + 1,
    linkQualityFormat: LINK_QUALITY_FORMATS[read('osd_crsf_lq_format')],
    voltageDecimals: read('osd_main_voltage_decimals'),
    altitudeDigits: read('osd_decimals_altitude'),
    distanceDigits: read('osd_decimals_distance'),
    coordinateDigits: read('osd_coordinate_digits'),
    consumptionDigits: read('osd_mah_precision'),
    rpmDigits: read('osd_esc_rpm_precision'),
    plusCodeDigits: read('osd_plus_code_digits'),
    plusCodeStart: read('osd_plus_code_short') * 2,
    batteryCapacity: read('battery_capacity'),
    minReturnDistance: read('nav_min_rth_distance') / 100,
    isWindInMetersPerSecond: isOn('osd_estimations_wind_mps'),
    hasHomingArrows: isOn('osd_hud_homing'),
    hasHomePoint: isOn('osd_hud_homepoint'),
    hudPeers: read('osd_hud_radar_disp'),
    hudWaypoints: read('osd_hud_wp_disp'),
    hudPeerMin: read('osd_hud_radar_range_min'),
    hudPeerMax: read('osd_hud_radar_range_max'),
    hudMarginX: read('osd_hud_margin_h'),
    hudMarginY: read('osd_hud_margin_v'),
    planeWarning: read('osd_adsb_distance_warning'),
    planeAlert: read('osd_adsb_distance_alert'),
    hasPlaneDetails: isOn('osd_adsb_warning_style'),
    cameraWidth: read('osd_camera_fov_h'),
    cameraHeight: read('osd_camera_fov_v'),
    cameraTilt: read('osd_camera_uptilt'),
    maxHorizonPitch: read('osd_ahi_max_pitch'),
    horizonOffset: read('osd_horizon_offset'),
    isRollReversed: isOn('osd_ahi_reverse_roll'),
    isTiltCompensated: isOn('osd_ahi_camera_uptilt_comp'),
    leftSidebar: SCROLLS[read('osd_left_sidebar_scroll')],
    rightSidebar: SCROLLS[read('osd_right_sidebar_scroll')],
    hasSidebarArrows: isOn('osd_sidebar_scroll_arrows'),
    sidebarHeight: read('osd_sidebar_height'),
    sidebarOffset: read('osd_sidebar_horizontal_offset'),
    switchNames: texts.switchNames,
    hasSwitchesFirst: !isOn('osd_switch_indicators_align_left'),
    hasPanDegrees: isOn('osd_pan_servo_indicator_show_degrees'),
    currentLimit: read('limit_cont_current'),
    powerLimit: read('limit_cont_power'),
    temperatureSensors: texts.temperatureSensors,
    isTemperatureAlignedRight: isOn('osd_temp_label_align'),
    customElements: texts.customElements,
  }
}
