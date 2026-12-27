import { checkScreens, parseParams } from '../ardupilot/file'
import { GOGGLES_OPTIONS as ARDUPILOT_GOGGLES } from '../ardupilot/goggles'
import { createModel as createArdupilotModel, createSource } from '../ardupilot/model'
import { DEFAULT_GOGGLES as INAV_DEFAULT, GOGGLES_OPTIONS as INAV_GOGGLES } from '../inav/goggles'
import { createModel as createInavModel, createSource as createInavSource } from '../inav/model'

import { detectFirmware, type LayoutFirmware } from './detectFirmware'
import type { GogglesOptions, OsdModel } from './model'

interface OsdFirmware {
  createModel: (source: string) => OsdModel
  goggles: GogglesOptions
  /** The text of a new layout for these goggles. */
  createSource: (goggles: string) => string
  defaultGoggles: string
}

export const OSD_FIRMWARES: Record<LayoutFirmware, OsdFirmware> = {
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
}

export const createModel = (source: string) =>
  OSD_FIRMWARES[detectFirmware(source)].createModel(source)

/** Throws when the text has no OSD screens. */
export function checkLayout(source: string) {
  if (detectFirmware(source) === 'ardupilot') {
    checkScreens(parseParams(source))
  }
}
