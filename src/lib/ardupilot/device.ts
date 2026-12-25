import { ELEMENT_IDS, type ElementId } from './draw'
import { isOsdParam } from './file'
import { param, type Params } from './params'

export interface ParamChange {
  name: string
  from: number | undefined
  to: number
}

export const toSource = (params: Iterable<[string, number]>) =>
  [...params].map(([name, value]) => `${name},${value}`).join('\n') + '\n'

export const osdParams = (params: Params) => [...params].filter(([name]) => isOsdParam(name))

/** ArduPilot lists the other parameters of the OSD and of a screen only after these are on. */
const switchOf = (name: string) => {
  const screen = name.match(/^OSD\d_/)?.[0]
  return screen && !name.endsWith('_ENABLE') ? `${screen}ENABLE` : 'OSD_TYPE'
}

const RESTART_NAMES = ['OSD_TYPE', 'OSD_TYPE2', 'MSP_OPTIONS']
export const needsRestart = (name: string) => RESTART_NAMES.includes(name)

/** Finds what to write so that a flight controller gets the screens of a layout. */
export function compareOsd(device: Params, layout: Params) {
  const changes: ParamChange[] = []
  const unsupported: ElementId[] = []
  for (const [name, to] of osdParams(layout)) {
    const from = device.get(name)
    if (from !== undefined) {
      if (Math.fround(from) !== Math.fround(to)) changes.push({ name, from, to })
      continue
    }
    const isOn = (params: Params) => {
      const isScreenOn = param(params, switchOf(name)) !== 0
      return isScreenOn && param(params, 'OSD_TYPE') !== 0
    }
    if (!isOn(layout)) continue
    if (!isOn(device)) changes.push({ name, from, to })
    else if (to !== 0) {
      const id = ELEMENT_IDS.find((id) => name.endsWith(`_${id}_EN`))
      if (id && !unsupported.includes(id)) unsupported.push(id)
    }
  }
  return { changes, unsupported }
}
