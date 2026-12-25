import firmware from './firmware.json'

/** Values by full parameter name, such as OSD1_ALTITUDE_X. */
export type Params = ReadonlyMap<string, number>

export const SCREENS = [1, 2, 3, 4]

const OPTIONS_NAME = 'MSP_OPTIONS'
const INTEGER_LIMITS = { int8: 0x7f, int16: 0x7fff, int32: 0x7fffffff }

type ParamType = keyof typeof INTEGER_LIMITS | 'float'

const known = new Map(
  firmware.params.map(({ name, type, value }) => [name, { type: type as ParamType, value }]),
)

known.set(OPTIONS_NAME, { type: 'int32', value: 0 })

for (const screen of SCREENS.slice(1)) {
  for (const { name, type, value } of firmware.params) {
    if (!name.startsWith('OSD1_')) {
      continue
    }

    known.set(name.replace('OSD1_', `OSD${screen}_`), {
      type: type as ParamType,
      value: name === 'OSD1_ENABLE' ? 0 : value,
    })
  }
}

export const paramType = (name: string): ParamType => known.get(name)?.type ?? 'float'

// Builds with link statistics measure RSSI in dBm, and only they have this parameter.
const hasLinkStatistics = (params: Params) => params.has('OSD_W_LQ')
const RSSI_WARNING_PERCENT = 30

/** The value the firmware would use, which is the default when the file has none. */
export function param(params: Params, name: string): number {
  const { type, value: initial } = known.get(name) ?? { type: 'float', value: 0 }

  const value =
    params.get(name) ??
    (name === 'OSD_W_RSSI' && !hasLinkStatistics(params) ? RSSI_WARNING_PERCENT : initial)

  if (type === 'float') {
    return Math.fround(value)
  }

  const limit = INTEGER_LIMITS[type]

  return Math.min(limit, Math.max(-limit - 1, Math.trunc(value)))
}

/** Leaves out the changes that give the value of the file again. */
export function applyParams(base: Params, changes: Params, added: Iterable<[string, number]>) {
  const next = new Map(changes)

  for (const [name, value] of added) {
    if (base.get(name) === value) {
      next.delete(name)
    } else {
      next.set(name, value)
    }
  }

  return next
}

export const paramNames = () => [...known.keys()]

export interface ScreenElement {
  /** The part of the parameter name after OSD1_. */
  id: string
  isEnabled: boolean
  x: number
  y: number
}

export const elementOf = (params: Params, screen: number, id: string): ScreenElement => ({
  id,
  isEnabled: param(params, `OSD${screen}_${id}_EN`) !== 0,
  x: param(params, `OSD${screen}_${id}_X`),
  y: param(params, `OSD${screen}_${id}_Y`),
})
