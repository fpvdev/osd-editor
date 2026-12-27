import { createSettings, numberedOptions, type SettingsInfo } from '../osd/cliSettings'
import type { ChoiceSetting, NumberSetting, OsdSettings } from '../osd/model'
import type { Values } from '../values'

import { PROFILES, setting, type SettingName } from './file'
import { packTimer, unpackTimer, type TimerNumbers } from './fileSettings'
import { GOGGLES_OPTIONS } from './goggles'

const INFO: SettingsInfo<SettingName> = {
  choices: [
    {
      name: 'osd_units',
      label: 'Units',
      options: numberedOptions('Imperial', 'Metric', 'British'),
    },
    {
      name: 'osd_profile',
      label: 'Profile after power on',
      options: PROFILES.map((profile) => ({ id: String(profile), label: `Profile ${profile}` })),
    },
    {
      name: 'osd_stick_overlay_radio_mode',
      label: 'Sticks',
      options: [1, 2, 3, 4].map((mode) => ({ id: String(mode), label: `Mode ${mode}` })),
    },
  ],
  numbers: [
    { name: 'osd_rssi_alarm', label: 'RSSI, %', min: 0, max: 100 },
    { name: 'osd_link_quality_alarm', label: 'Link quality', min: 0, max: 300 },
    { name: 'osd_rssi_dbm_alarm', label: 'RSSI, dBm', min: -130, max: 0 },
    { name: 'osd_cap_alarm', label: 'Used capacity, mAh', min: 0, max: 20000 },
    { name: 'osd_alt_alarm', label: 'Altitude, m', min: 0, max: 10000 },
    { name: 'osd_distance_alarm', label: 'Distance to home, m', min: 0, max: 65535 },
    { name: 'osd_esc_temp_alarm', label: 'ESC, °C', min: 0, max: 255 },
    { name: 'osd_ah_max_pit', label: 'Horizon range, pitch, °', min: 0, max: 90 },
    { name: 'osd_ah_max_rol', label: 'Horizon range, roll, °', min: 0, max: 90 },
    { name: 'osd_camera_frame_width', label: 'Camera frame, columns', min: 2, max: 30 },
    { name: 'osd_camera_frame_height', label: 'Camera frame, rows', min: 2, max: 16 },
  ],
  checks: [
    { name: 'osd_ah_invert', label: 'Inverted horizon' },
    { name: 'osd_gps_sats_show_pdop', label: 'Accuracy next to the satellites' },
  ],
}

const TIMERS = [
  { name: 'osd_tim1', label: 'Timer 1' },
  { name: 'osd_tim2', label: 'Timer 2' },
] as const

const SOURCES = numberedOptions(
  'Time since power on',
  'Flight time',
  'Time of the last flight',
  'Flight time, or time since power on',
  'Time since launch',
)

const PRECISIONS = numberedOptions('Seconds', 'Hundredths', 'Tenths')

export function osdSettings(values: Values): OsdSettings {
  const { choices, numbers, checks } = createSettings(INFO, (name) => setting(values, name))

  const goggles: ChoiceSetting = {
    name: 'vcd_video_system',
    label: 'Goggles',
    options: GOGGLES_OPTIONS.options,
    value: GOGGLES_OPTIONS.chosen(values)!,
    change: GOGGLES_OPTIONS.choose,
  }

  const timers = TIMERS.map(({ name, label }) => {
    const timer = unpackTimer(setting(values, name))

    const change = (part: Partial<TimerNumbers>): [string, number][] => [
      [name, packTimer({ ...timer, ...part })],
    ]

    const source: ChoiceSetting = {
      name,
      label,
      options: SOURCES,
      value: String(timer.source),
      change: (value) => change({ source: Number(value) }),
    }

    const precision: ChoiceSetting = {
      name,
      label: `${label} shows`,
      options: PRECISIONS,
      value: String(timer.precision),
      change: (value) => change({ precision: Number(value) }),
    }

    const alarm: NumberSetting = {
      name,
      label: `${label}, min`,
      min: 0,
      max: 127,
      isInteger: true,
      value: timer.alarm,
      change: (value) => change({ alarm: value }),
    }

    return { choices: [source, precision], alarm }
  })

  return {
    choices: [goggles, ...choices, ...timers.flatMap((timer) => timer.choices)],
    numbers: [...timers.map(({ alarm }) => alarm), ...numbers],
    checks,
  }
}
