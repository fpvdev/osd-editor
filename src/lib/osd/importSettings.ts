import type { Firmware } from '../symbols'
import type { Changes, Values } from '../values'

import type { OsdModel } from './model'

interface Layout {
  model: OsdModel
  values: Values
}

type Units = 'metric' | 'metric-mph' | 'imperial' | 'uk' | 'si' | 'aviation'

/** The units in the order of the values that the firmware gives them. */
const UNITS: Record<Firmware, Units[]> = {
  ardupilot: ['metric', 'imperial', 'si', 'aviation'],
  inav: ['imperial', 'metric', 'metric-mph', 'uk', 'aviation'],
  betaflight: ['imperial', 'metric', 'metric-mph'],
}

/** For firmwares that do not have the units. */
const CLOSEST_UNITS: Record<Units, Units> = {
  metric: 'metric',
  'metric-mph': 'metric',
  imperial: 'imperial',
  uk: 'imperial',
  si: 'metric',
  aviation: 'imperial',
}

const UNITS_NAME: Record<Firmware, string> = {
  ardupilot: 'OSD_UNITS',
  inav: 'osd_units',
  betaflight: 'osd_units',
}

/** Warning levels that mean the same. */
const LEVELS: Partial<Record<Firmware, string>>[] = [
  { ardupilot: 'OSD_W_RSSI', inav: 'osd_rssi_alarm', betaflight: 'osd_rssi_alarm' },
  { ardupilot: 'OSD_W_LQ', inav: 'osd_link_quality_alarm', betaflight: 'osd_link_quality_alarm' },
  { ardupilot: 'OSD_W_SNR', inav: 'osd_snr_alarm' },
  { inav: 'osd_rssi_dbm_alarm', betaflight: 'osd_rssi_dbm_alarm' },
  { inav: 'osd_alt_alarm', betaflight: 'osd_alt_alarm' },
  { inav: 'osd_dist_alarm', betaflight: 'osd_distance_alarm' },
  { inav: 'osd_esc_temp_alarm_max', betaflight: 'osd_esc_temp_alarm' },
]

function convertUnits(from: Layout, to: Layout): Changes {
  const units = UNITS[from.model.firmware][from.values.get(UNITS_NAME[from.model.firmware]) ?? 0]
  const known = UNITS[to.model.firmware]
  const value = known.includes(units) ? units : CLOSEST_UNITS[units]

  return [[UNITS_NAME[to.model.firmware], known.indexOf(value)]]
}

function convertLevels(from: Layout, to: Layout): Changes {
  const numbersOf = ({ model, values }: Layout) => model.settings(values, false).numbers
  const source = numbersOf(from)
  const target = numbersOf(to)

  return LEVELS.flatMap((names) => {
    const level = source.find(({ name }) => name === names[from.model.firmware])
    const field = target.find(({ name }) => name === names[to.model.firmware])
    const isValid = level && field && level.value >= field.min && level.value <= field.max

    return isValid ? field.change(level.value) : []
  })
}

function copySettings(from: Layout, to: Layout): Changes {
  const { choices, numbers, checks } = to.model.settings(to.values, false)
  const names = new Set([...choices, ...numbers, ...checks].map(({ name }) => name))

  return [...names]
    .filter((name) => from.values.has(name) && !to.model.goggles.settings.includes(name))
    .map((name) => [name, from.values.get(name)!])
}

/** Takes the settings of the OSD, and from another firmware only the units and warning levels. */
export const importSettings = (from: Layout, to: Layout): Changes =>
  from.model.firmware === to.model.firmware
    ? copySettings(from, to)
    : [...convertUnits(from, to), ...convertLevels(from, to)]
