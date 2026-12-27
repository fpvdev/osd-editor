import {
  createAnalogDisplay,
  createDisplay,
  HD_53,
  type CameraId,
  type Display,
} from '../osd/display'
import { HDZERO_PLACE, SD, WTFOS_60 } from '../osd/goggles'
import type { GogglesOptions } from '../osd/model'
import type { Changes, Values } from '../values'

import { setting } from './file'

const VIDEO = { automatic: 0, pal: 1, ntsc: 2, hd: 3 }
const DEVICE = { automatic: 1, msp: 3 }

const GOGGLES = [
  { id: 'dji', label: 'DJI O3 / O4, Walksnail Avatar' },
  { id: 'hdzero', label: 'HDZero' },
  { id: 'wtfos', label: 'DJI FPV with wtfos' },
  { id: 'sd', label: 'HD goggles, 30 × 16' },
  { id: 'pal', label: 'Analog, PAL' },
  { id: 'ntsc', label: 'Analog, NTSC' },
  { id: 'auto', label: 'Analog, automatic' },
]

export const DEFAULT_GOGGLES = 'dji'

const SUMMARIES: Record<string, string> = {
  dji: 'DJI / Avatar',
  hdzero: 'HDZero',
  wtfos: 'wtfos',
  sd: 'HD',
}

const DISPLAYS: Record<string, Display> = {
  dji: HD_53,
  hdzero: createDisplay(HDZERO_PLACE),
  wtfos: WTFOS_60,
  sd: SD,
}

const ANALOG: Record<string, number> = {
  pal: VIDEO.pal,
  ntsc: VIDEO.ntsc,
  auto: VIDEO.automatic,
}

const isAnalog = (id: string) => id in ANALOG

export const displayOf = (id: string, camera: CameraId) =>
  isAnalog(id) ? createAnalogDisplay(id === 'ntsc' ? 'ntsc' : 'pal', camera) : DISPLAYS[id]

/** HD goggles tell their grid to the flight controller, which keeps it in the settings. */
function gogglesOf(values: Values) {
  const video = setting(values, 'vcd_video_system')

  if (video !== VIDEO.hd) {
    const isMsp = setting(values, 'osd_displayport_device') === DEVICE.msp

    return isMsp ? 'sd' : Object.keys(ANALOG).find((id) => ANALOG[id] === video)!
  }

  const columns = setting(values, 'osd_canvas_width')
  const widest = ['wtfos', 'dji', 'hdzero'].find((id) => columns >= DISPLAYS[id].columns)

  return widest ?? 'sd'
}

function choose(id: string): Changes {
  const { columns, rows } = displayOf(id, 'wide').visible
  const isHd = !isAnalog(id) && id !== 'sd'

  return [
    ['vcd_video_system', isHd ? VIDEO.hd : (ANALOG[id] ?? VIDEO.pal)],
    ['osd_displayport_device', isAnalog(id) ? DEVICE.automatic : DEVICE.msp],
    ['osd_canvas_width', columns],
    ['osd_canvas_height', rows],
  ]
}

export const GOGGLES_OPTIONS: GogglesOptions = {
  options: GOGGLES,
  settings: ['vcd_video_system'],
  hiddenForNew: ['sd', 'auto'],
  isAnalog,
  isAnalogLayout: (values) => isAnalog(gogglesOf(values)),
  chosen: gogglesOf,
  summary: (values) => SUMMARIES[gogglesOf(values)] ?? 'Analog',
  choose,
}
