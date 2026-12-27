import { checkScreens, parseParams } from '../ardupilot/file'
import { GOGGLES_OPTIONS as ARDUPILOT_GOGGLES } from '../ardupilot/goggles'
import { createModel as createArdupilotModel, createSource } from '../ardupilot/model'
import {
  DEFAULT_GOGGLES as BETAFLIGHT_DEFAULT,
  GOGGLES_OPTIONS as BETAFLIGHT_GOGGLES,
} from '../betaflight/goggles'
import {
  createModel as createBetaflightModel,
  createSource as createBetaflightSource,
} from '../betaflight/model'
import { DEFAULT_GOGGLES as INAV_DEFAULT, GOGGLES_OPTIONS as INAV_GOGGLES } from '../inav/goggles'
import { createModel as createInavModel, createSource as createInavSource } from '../inav/model'
import type { Firmware } from '../symbols'

import { detectFirmware } from './detectFirmware'
import type { GogglesOptions, OsdModel } from './model'

interface OsdFirmware {
  createModel: (source: string) => OsdModel
  goggles: GogglesOptions
  /** The text of a new layout for these goggles. */
  createSource: (goggles: string) => string
  defaultGoggles: string
}

export const OSD_FIRMWARES: Record<Firmware, OsdFirmware> = {
  ardupilot: {
    createModel: createArdupilotModel,
    createSource,
    goggles: ARDUPILOT_GOGGLES,
    defaultGoggles: 'dji',
  },
  inav: {
    createModel: createInavModel,
    createSource: createInavSource,
    goggles: INAV_GOGGLES,
    defaultGoggles: INAV_DEFAULT,
  },
  betaflight: {
    createModel: createBetaflightModel,
    createSource: createBetaflightSource,
    goggles: BETAFLIGHT_GOGGLES,
    defaultGoggles: BETAFLIGHT_DEFAULT,
  },
}

export const createModel = (source: string) =>
  OSD_FIRMWARES[detectFirmware(source)].createModel(source)

/** Throws when the text has no OSD screens. */
export function checkLayout(source: string) {
  if (detectFirmware(source) === 'ardupilot') {
    checkScreens(parseParams(source))
  }
}
