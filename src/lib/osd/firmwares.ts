import { checkScreens, PARAM_FORMAT, parseParams } from '../ardupilot/file'
import { GOGGLES_OPTIONS as ARDUPILOT_GOGGLES } from '../ardupilot/goggles'
import { createModel as createArdupilotModel, createSource } from '../ardupilot/model'
import { BETAFLIGHT_FORMAT } from '../betaflight/file'
import {
  DEFAULT_GOGGLES as BETAFLIGHT_DEFAULT,
  GOGGLES_OPTIONS as BETAFLIGHT_GOGGLES,
} from '../betaflight/goggles'
import {
  createModel as createBetaflightModel,
  createSource as createBetaflightSource,
} from '../betaflight/model'
import { INAV_FORMAT } from '../inav/file'
import { DEFAULT_GOGGLES as INAV_DEFAULT, GOGGLES_OPTIONS as INAV_GOGGLES } from '../inav/goggles'
import { createModel as createInavModel, createSource as createInavSource } from '../inav/model'
import { firmwareLabel, type Firmware } from '../symbols'
import type { ValueFormat, Values } from '../values'

import { detectFirmware } from './detectFirmware'
import type { GogglesOptions, OsdModel } from './model'

interface OsdFirmware {
  createModel: (source: string) => OsdModel
  format: ValueFormat
  goggles: GogglesOptions
  /** The text of a new layout for these goggles. */
  createSource: (goggles: string) => string
  defaultGoggles: string
}

export const OSD_FIRMWARES: Record<Firmware, OsdFirmware> = {
  ardupilot: {
    createModel: createArdupilotModel,
    format: PARAM_FORMAT,
    createSource,
    goggles: ARDUPILOT_GOGGLES,
    defaultGoggles: 'dji',
  },
  inav: {
    createModel: createInavModel,
    format: INAV_FORMAT,
    createSource: createInavSource,
    goggles: INAV_GOGGLES,
    defaultGoggles: INAV_DEFAULT,
  },
  betaflight: {
    createModel: createBetaflightModel,
    format: BETAFLIGHT_FORMAT,
    createSource: createBetaflightSource,
    goggles: BETAFLIGHT_GOGGLES,
    defaultGoggles: BETAFLIGHT_DEFAULT,
  },
}

export const createModel = (source: string) =>
  OSD_FIRMWARES[detectFirmware(source)].createModel(source)

/** The firmware and the video of a layout. */
export function describeLayout({ source, changes }: { source: string; changes?: Values }) {
  const firmware = detectFirmware(source)
  const { goggles, format } = OSD_FIRMWARES[firmware]
  const values = new Map([...format.parse(source), ...(changes ?? [])])

  return [firmwareLabel(firmware), goggles.summary(values)]
}

/** Firmware can be built without the OSD, and ArduPilot hides it while it is off. */
const hasOsd = (firmware: Firmware, values: Values) =>
  [...values.keys()].some((name) =>
    firmware === 'ardupilot' ? /^OSD\d_/.test(name) : name.startsWith('osd_'),
  )

/** Tells why the layout of a flight controller cannot be opened. */
export function deviceProblem(firmware: Firmware, values: Values) {
  if (hasOsd(firmware, values)) {
    return null
  }

  return values.get('OSD_TYPE') === 0
    ? 'The OSD of this flight controller is off. Set OSD_TYPE to 5 for HD goggles or to 1 for analog video, restart it and connect again.'
    : 'The firmware of this flight controller has no OSD.'
}

/** Throws when the text has no OSD screens. */
export function checkLayout(source: string) {
  if (detectFirmware(source) === 'ardupilot') {
    checkScreens(parseParams(source))
  }
}
