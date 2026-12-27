import { readCommands } from '../cli'
import type { Values } from '../values'

import { PROFILES, setting, type SettingName } from './file'
import type { Readings } from './readings'
import {
  DEFAULT_SETTINGS,
  type Settings,
  type Timer,
  type TimerPrecision,
  type TimerSource,
  type Units,
} from './settings'

const UNITS: Units[] = ['imperial', 'metric', 'british']

const TIMER_SOURCES: TimerSource[] = ['on', 'armed-total', 'armed-last', 'on-or-armed', 'launch']
const TIMER_PRECISIONS: TimerPrecision[] = ['seconds', 'hundredths', 'tenths']

/** The parts of a timer setting as numbers, which are also their places in the lists above. */
export interface TimerNumbers {
  source: number
  precision: number
  /** Minutes. */
  alarm: number
}

export const packTimer = ({ source, precision, alarm }: TimerNumbers) =>
  source | (precision << 4) | (alarm << 8)

export const unpackTimer = (value: number): TimerNumbers => ({
  source: value & 0xf,
  precision: (value >> 4) & 0xf,
  alarm: value >> 8,
})

function readTimer(value: number): Timer {
  const { source, precision, alarm } = unpackTimer(value)

  return {
    source: TIMER_SOURCES[source] ?? 'on',
    precision: TIMER_PRECISIONS[precision] ?? 'seconds',
    alarm,
  }
}

/** The parts of a dump that are texts and lists. They are shown, but not changed here. */
export interface FileTexts {
  profileNames: string[]
  names: Omit<Settings['profileNames'], 'osd'>
  shownChannels: number[]
  /** What the preview shows instead of the sample flight. */
  readings: Partial<Readings>
}

export function readTexts(source: string): FileTexts {
  const texts = readCommands(source)

  /** The CLI writes an empty text as a hyphen. */
  const read = (name: string) => texts.get(name)?.replace(/^-$/, '') ?? ''

  const craftName = read('craft_name') || read('name')
  const pilotName = read('pilot_name')

  return {
    profileNames: PROFILES.map((profile) => read(`osd_profile_${profile}_name`)),
    names: {
      pid: read('profile_name'),
      rate: read('rateprofile_name'),
      battery: read('battery_profile_name'),
    },
    shownChannels:
      texts.get('osd_rcchannels')?.split(',').map(Number) ?? DEFAULT_SETTINGS.shownChannels,
    readings: {
      ...(craftName && { craftName }),
      ...(pilotName && { pilotName }),
    },
  }
}

export function settingsOf(values: Values, profile: number, texts: FileTexts): Settings {
  const read = (name: SettingName) => setting(values, name)

  return {
    units: UNITS[read('osd_units')],
    altitudeAlarm: read('osd_alt_alarm'),
    capacityAlarm: read('osd_cap_alarm'),
    distanceAlarm: read('osd_distance_alarm'),
    linkQualityAlarm: read('osd_link_quality_alarm'),
    rssiAlarm: read('osd_rssi_alarm'),
    rssiDbmAlarm: read('osd_rssi_dbm_alarm'),
    escTemperatureAlarm: read('osd_esc_temp_alarm'),
    timers: [readTimer(read('osd_tim1')), readTimer(read('osd_tim2'))],
    batteryCapacity: read('bat_capacity'),
    minCellVoltage: read('vbat_min_cell_voltage'),
    maxCellVoltage: read('vbat_max_cell_voltage'),
    maxHorizonPitch: read('osd_ah_max_pit'),
    maxHorizonRoll: read('osd_ah_max_rol'),
    isHorizonInverted: read('osd_ah_invert') !== 0,
    radioMode: read('osd_stick_overlay_radio_mode') as Settings['radioMode'],
    cameraFrame: {
      width: read('osd_camera_frame_width'),
      height: read('osd_camera_frame_height'),
    },
    hasPdop: read('osd_gps_sats_show_pdop') !== 0,
    auxiliarySymbol: read('osd_aux_symbol'),
    shownChannels: texts.shownChannels,
    profile,
    profileNames: { ...texts.names, osd: texts.profileNames[profile - 1] },
  }
}
