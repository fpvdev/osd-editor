import type { ParamDocs } from './docs'
import { ELEMENT_IDS, type ElementId } from './draw'
import { isOsdParam } from './file'
import { param, type Params } from './params'
import { adaptParams, isLatest } from './versions'

export interface ParamChange {
  name: string
  from: number | undefined
  to: number
  /** The name in the other version of ArduPilot that the value comes from. */
  origin?: string
}

export const toSource = (params: Iterable<[string, number]>) =>
  [...params].map(([name, value]) => `${name},${value}\n`).join('')

/** ArduPilot lists the other parameters of the OSD and of a screen only after these are on. */
const switchOf = (name: string) => {
  const screen = /^OSD\d_/.exec(name)?.[0]

  return screen && !name.endsWith('_ENABLE') ? `${screen}ENABLE` : 'OSD_TYPE'
}

const RESTART_NAMES = ['OSD_TYPE', 'OSD_TYPE2', 'MSP_OPTIONS']

export const needsRestart = (name: string) => RESTART_NAMES.includes(name)

/** ArduPilot keeps numbers as 32-bit floats, so a file can have more digits. */
export const isSameValue = (a: number | undefined, b: number | undefined) =>
  a === b || (a !== undefined && b !== undefined && Math.fround(a) === Math.fround(b))

/** Counters, and values that the sensors get at every start. */
const SET_BY_FIRMWARE =
  /^(STAT_\w+|MIS_TOTAL|BARO\d_GND_PRESS|BARO_GND_TEMP|BARO_FIELD_ELV|ARSPD\d?_OFFSET|INS\d?_GYR\d?(OFFS_[XYZ]|_CALTEMP))$/

/** Tells whether nobody has changed the flight controller between two readings. */
export function isSameReading(a: Params, b: Params) {
  const names = new Set([...a.keys(), ...b.keys()])
  const isCompassAutomatic = a.get('COMPASS_AUTODEC') === 1 && b.get('COMPASS_AUTODEC') === 1

  return [...names].every(
    (name) =>
      SET_BY_FIRMWARE.test(name) ||
      (name === 'COMPASS_DEC' && isCompassAutomatic) ||
      isSameValue(a.get(name), b.get(name)),
  )
}

/**
 * Finds what to write, with the names and units of the version that the device has. Parameters that
 * the version does not have are unsupported.
 */
export function compareParams(device: Params, wanted: Params, docs: ParamDocs | null) {
  const changes: ParamChange[] = []
  const hidden: ParamChange[] = []
  const unsupported: string[] = []

  for (const { name, value: to, origin } of adaptParams(wanted, device)) {
    const from = device.get(name)

    if (isSameValue(from, to)) {
      continue
    }

    if (from !== undefined) {
      changes.push({ name, from, to, origin })
    } else if (docs && isLatest(device) && !docs.get(name)) {
      unsupported.push(origin ?? name)
    }
    // ArduPilot does not list the parameters of functions that are off. They come after the rest.
    else {
      hidden.push({ name, from, to, origin })
    }
  }

  return { changes: [...changes, ...hidden], unsupported }
}

/** Finds what to write so that a flight controller gets the screens of a layout. */
export function compareOsd(device: Params, layout: Params) {
  const changes: ParamChange[] = []
  const unsupported: ElementId[] = []

  for (const [name, to] of layout) {
    if (!isOsdParam(name)) {
      continue
    }

    const from = device.get(name)

    if (from !== undefined) {
      if (!isSameValue(from, to)) {
        changes.push({ name, from, to })
      }

      continue
    }

    const isOn = (params: Params) => {
      const isScreenOn = param(params, switchOf(name)) !== 0

      return isScreenOn && param(params, 'OSD_TYPE') !== 0
    }

    if (!isOn(layout)) {
      continue
    }

    if (!isOn(device)) {
      changes.push({ name, from, to })
    } else if (to !== 0) {
      const id = ELEMENT_IDS.find((element) => name.endsWith(`_${element}_EN`))

      if (id && !unsupported.includes(id)) {
        unsupported.push(id)
      }
    }
  }

  return { changes, unsupported }
}
