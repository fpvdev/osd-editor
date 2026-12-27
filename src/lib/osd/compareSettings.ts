import type { ParamChange } from '../device/reading'
import type { Values } from '../values'

export interface DeviceDifferences {
  changes: ParamChange[]
  /** Elements and settings of the layout that the flight controller does not have. */
  unsupported: string[]
}

interface CompareOptions {
  isOsdSetting: (name: string) => boolean
  /** The values that need nothing from the firmware: defaults and elements that are off. */
  isUnused: (name: string, value: number) => boolean
  labelOf: (name: string, value: number) => string
}

/** Finds what to write so that INAV or Betaflight gets a layout. */
export function compareSettings(
  device: Values,
  layout: Values,
  { isOsdSetting, isUnused, labelOf }: CompareOptions,
): DeviceDifferences {
  const wanted = [...layout].filter(([name]) => isOsdSetting(name))

  return {
    changes: wanted
      .map(([name, to]) => ({ name, from: device.get(name), to }))
      .filter(({ from, to }) => from !== undefined && from !== to),
    unsupported: wanted
      .filter(([name, value]) => !device.has(name) && !isUnused(name, value))
      .map(([name, value]) => labelOf(name, value)),
  }
}
