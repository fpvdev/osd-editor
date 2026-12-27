import { createCliFormat } from '../cli'
import type { Values } from '../values'

import { ELEMENT_IDS, type ElementId } from './elements'
import firmware from './firmware.json'

/** The numbers of the profiles, as the firmware counts them. */
export const PROFILES = [1, 2, 3]

const OFF_ON = ['OFF', 'ON']

/** Settings that have names for their values. */
const CHOICES = {
  vcd_video_system: ['AUTO', 'PAL', 'NTSC', 'HD'],
  osd_displayport_device: ['NONE', 'AUTO', 'MAX7456', 'MSP', 'FRSKYOSD', 'FBOSD'],
  osd_units: ['IMPERIAL', 'METRIC', 'BRITISH'],
  osd_ah_invert: OFF_ON,
  osd_gps_sats_show_pdop: OFF_ON,
}

const INITIAL = {
  vcd_video_system: 3,
  osd_displayport_device: 1,
  osd_canvas_width: 53,
  osd_canvas_height: 20,
  osd_units: 1,
  osd_ah_invert: 0,
  osd_gps_sats_show_pdop: 0,
  osd_rssi_alarm: 20,
  osd_link_quality_alarm: 80,
  osd_rssi_dbm_alarm: -60,
  osd_cap_alarm: 2200,
  osd_alt_alarm: 100,
  osd_distance_alarm: 0,
  osd_esc_temp_alarm: 0,
  osd_ah_max_pit: 20,
  osd_ah_max_rol: 40,
  osd_tim1: 2560,
  osd_tim2: 2561,
  osd_stick_overlay_radio_mode: 2,
  osd_camera_frame_width: 24,
  osd_camera_frame_height: 11,
  osd_aux_symbol: 65,
  osd_profile: 1,
  bat_capacity: 0,
  vbat_min_cell_voltage: 330,
  vbat_max_cell_voltage: 430,
}

export type SettingName = keyof typeof INITIAL

export const setting = (values: Values, name: SettingName) => values.get(name) ?? INITIAL[name]

const names = new Map(ELEMENT_IDS.map((id, i) => [id, firmware.names[i]]))

/** The setting with the place of an element. */
export const positionName = (id: ElementId) => names.get(id) ?? ''

/** The other elements have no setting of their own. */
export const PLACED_ELEMENTS = ELEMENT_IDS.filter((id) => names.get(id))

const elementsByName = new Map(PLACED_ELEMENTS.map((id) => [positionName(id), id]))

/** The element of a setting, or undefined when the setting is something else. */
export const elementOfName = (name: string) => elementsByName.get(name)

const PROFILE_BIT = 11
const LOOK_BIT = 14

export interface Position {
  x: number
  y: number
  look: number
  profiles: number[]
}

/** Betaflight keeps the place, the profiles and the look of an element in one number. */
export const packPosition = ({ x, y, look, profiles }: Position) =>
  (x & 0x1f) |
  ((x & 0x20) << 5) |
  ((y & 0x1f) << 5) |
  (look << LOOK_BIT) |
  profiles.reduce((flags, profile) => flags | (1 << (profile - 1 + PROFILE_BIT)), 0)

export const unpackPosition = (value: number): Position => ({
  x: (value & 0x1f) | ((value >> 5) & 0x20),
  y: (value >> 5) & 0x1f,
  look: (value >> LOOK_BIT) & 3,
  profiles: PROFILES.filter((profile) => value & (1 << (profile - 1 + PROFILE_BIT))),
})

const initialPositions = PLACED_ELEMENTS.map((id): [string, number] => [
  positionName(id),
  firmware.positions[ELEMENT_IDS.indexOf(id)],
])

export const BETAFLIGHT_CLI = createCliFormat({
  initial: new Map([...Object.entries(INITIAL), ...initialPositions]),
  choices: CHOICES,
})

export const { format: BETAFLIGHT_FORMAT, valueText } = BETAFLIGHT_CLI

export const isOsdSetting = (name: string) => name.startsWith('osd_') || name === 'vcd_video_system'
