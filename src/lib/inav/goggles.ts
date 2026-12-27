import {
  createAnalogDisplay,
  createDisplay,
  HD_53,
  type CameraId,
  type Display,
} from '../osd/display'
import { HDZERO_PLACE, SD, WTFOS_60 } from '../osd/goggles'
import type { GogglesOptions } from '../osd/model'
import type { Values } from '../values'

import { setting } from './file'
import { VIDEO_SYSTEM } from './fileSettings'

const label = (system: number, name: string) => ({ id: String(system), label: name })

/** The values of osd_video_system, the usual ones first. */
export const GOGGLES = [
  label(VIDEO_SYSTEM.dji, 'DJI O3 / O4'),
  label(VIDEO_SYSTEM.betaflightHd, 'DJI O3 / O4, Betaflight font'),
  label(VIDEO_SYSTEM.betaflightSd, 'DJI, Betaflight font, 30 × 16'),
  label(VIDEO_SYSTEM.avatar, 'Walksnail Avatar'),
  label(VIDEO_SYSTEM.hdzero, 'HDZero'),
  label(VIDEO_SYSTEM.wtfos, 'DJI FPV with wtfos'),
  label(VIDEO_SYSTEM.pal, 'Analog, PAL'),
  label(VIDEO_SYSTEM.ntsc, 'Analog, NTSC'),
  label(VIDEO_SYSTEM.automatic, 'Analog, automatic'),
]

export const DEFAULT_GOGGLES = String(VIDEO_SYSTEM.dji)

const SUMMARIES: Record<number, string> = {
  [VIDEO_SYSTEM.dji]: 'DJI O3 / O4',
  [VIDEO_SYSTEM.betaflightHd]: 'DJI O3 / O4',
  [VIDEO_SYSTEM.betaflightSd]: 'DJI',
  [VIDEO_SYSTEM.avatar]: 'Avatar',
  [VIDEO_SYSTEM.hdzero]: 'HDZero',
  [VIDEO_SYSTEM.wtfos]: 'wtfos',
  [VIDEO_SYSTEM.pal]: 'Analog',
  [VIDEO_SYSTEM.ntsc]: 'Analog',
  [VIDEO_SYSTEM.automatic]: 'Analog',
}

const ANALOG = [VIDEO_SYSTEM.automatic, VIDEO_SYSTEM.pal, VIDEO_SYSTEM.ntsc]

const isAnalog = (id: string) => ANALOG.includes(Number(id))

const gogglesOf = (values: Values) => String(setting(values, 'osd_video_system'))

const DISPLAYS: Record<number, Display> = {
  [VIDEO_SYSTEM.hdzero]: createDisplay(HDZERO_PLACE),
  [VIDEO_SYSTEM.wtfos]: WTFOS_60,
  [VIDEO_SYSTEM.betaflightSd]: SD,
}

export function displayOf(id: string, camera: CameraId) {
  if (isAnalog(id)) {
    return createAnalogDisplay(Number(id) === VIDEO_SYSTEM.ntsc ? 'ntsc' : 'pal', camera)
  }

  return DISPLAYS[Number(id)] ?? HD_53
}

export const GOGGLES_OPTIONS: GogglesOptions = {
  options: GOGGLES,
  settings: ['osd_video_system'],
  hiddenForNew: [VIDEO_SYSTEM.betaflightHd, VIDEO_SYSTEM.betaflightSd, VIDEO_SYSTEM.automatic].map(
    String,
  ),
  isAnalog,
  isAnalogLayout: (values) => isAnalog(gogglesOf(values)),
  chosen: gogglesOf,
  summary: (values) => SUMMARIES[setting(values, 'osd_video_system')],
  choose: (id) => [['osd_video_system', Number(id)]],
}
