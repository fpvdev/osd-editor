import { toSource } from '../device/reading'
import { layoutScopes } from '../osd/exportScopes'
import { fitScreen } from '../osd/layout'
import type { OsdModel } from '../osd/model'

import { ANALOG_FONTS, loadFont } from './analogFonts'
import { compareOsd } from './device'
import { ELEMENT_IDS, isInFeet, speedUnit, type ElementId } from './draw'
import { fileGuide, isOsdParam, PARAM_FORMAT, parseParams } from './file'
import {
  displayOf,
  GOGGLES_OPTIONS,
  isAnalog,
  OUTPUT,
  RESOLUTIONS,
  resolutionOf,
  symbolSet,
} from './goggles'
import { ELEMENT_GROUPS, ELEMENT_LABELS } from './labels'
import { osdSettings, screenSettings } from './osdSettings'
import { elementOf, param, paramNames, SCREENS, type Params } from './params'
import { createScene, drawSamples } from './scene'
import { nextVersionNote, screenWarnings } from './screenNotices'

/** Not in the usual builds of ArduPilot. */
const CUSTOM_ELEMENTS: ElementId[] = ['FLAP', 'RC_PWR', 'RSSIDBM', 'RC_SNR', 'RC_ANT', 'RC_LQ']
const CUSTOM_SETTINGS = ['OSD_W_LQ', 'OSD_W_SNR', 'OSD_W_STALL']

const usualElements = ELEMENT_IDS.filter((id) => !CUSTOM_ELEMENTS.includes(id))

const isScreenOn = (params: Params, screen: number) => param(params, `OSD${screen}_ENABLE`) !== 0

/** The elements that the firmware of the file has. */
function availableElements(params: Params): ElementId[] {
  const elements = ELEMENT_IDS.filter((id) =>
    SCREENS.some((screen) => params.has(`OSD${screen}_${id}_EN`)),
  )

  return elements.length > 0 ? elements : usualElements
}

/** Copies everything but the parameters that choose when the screen is shown. */
const copyScreen = (params: Params, from: number, to: number): [string, number][] =>
  paramNames()
    .filter((name) => name.startsWith(`OSD${from}_`) && !/_(ENABLE|CHAN_MIN|CHAN_MAX)$/.test(name))
    .filter((name) => params.has(name))
    .map((name) => [name.replace(`OSD${from}_`, `OSD${to}_`), param(params, name)])

/** A screen that was off gets the grid of the ones that are on. */
function prepareScreen(params: Params, screen: number): [string, number][] {
  const used = SCREENS.find((other) => isScreenOn(params, other))

  if (isScreenOn(params, screen) || !used) {
    return [[`OSD${screen}_ENABLE`, 1]]
  }

  return [
    [`OSD${screen}_ENABLE`, 1],
    [`OSD${screen}_TXT_RES`, resolutionOf(params, used)],
  ]
}

/** Parameters of a screen are hidden while it is off. */
function addedScreensNote(base: Params, changes: Params) {
  const added = SCREENS.filter((screen) => {
    const name = `OSD${screen}_ENABLE`

    return changes.get(name) && !base.get(name)
  })

  return added.length > 0
    ? `Screen ${added.join(', ')} was off, and the flight controller shows the parameters of its elements only after it is on. Write the file, refresh the parameters and write the file again.`
    : null
}

const createModelFor = (elements: ElementId[], source: string): OsdModel => ({
  firmware: 'ardupilot',
  format: PARAM_FORMAT,
  screens: SCREENS.map((id) => ({ id, label: `Screen ${id}`, short: String(id) })),
  isScreenOn,
  turnOn: (screen) => [[`OSD${screen}_ENABLE`, 1]],
  prepareScreen,
  maxColumn: 59,
  maxRow: 21,
  looks: {},
  hasSharedPositions: false,
  labels: ELEMENT_LABELS,
  groups: ELEMENT_GROUPS,
  background: new Set(['HORIZON']),
  fixed: new Set(),
  elements,
  nameOf: (screen, id) => `OSD${screen}_${id}`,
  elementOf,
  changeElement: (_, screen, id, { isEnabled, x, y }) => {
    const parts = { EN: isEnabled === undefined ? undefined : Number(isEnabled), X: x, Y: y }

    return Object.entries(parts).flatMap(([part, value]): [string, number][] =>
      value === undefined ? [] : [[`OSD${screen}_${id}_${part}`, value]],
    )
  },
  copyScreen,
  drawSamples,
  createScene,
  goggles: GOGGLES_OPTIONS,
  displayOf,
  gridOf: (params, screen) => RESOLUTIONS[resolutionOf(params, screen)] ?? null,
  symbolSet,
  isInFeet,
  speedUnit,
  analogFonts: {
    options: ANALOG_FONTS,
    description: 'ArduPilot has these fonts and writes the one from OSD_FONT to the OSD chip.',
    fileHint: 'BIN from the SD card of the flight controller, or MCM',
    load: loadFont,
    selected: (params) => param(params, 'OSD_FONT'),
    select: (id) => [['OSD_FONT', id]],
  },
  settings: osdSettings,
  screenSettings,
  warnings: screenWarnings,
  note: nextVersionNote,
  symbolsHint: 'Change the symbols in Settings or choose another font.',
  isOsdSetting: isOsdParam,
  exportScopes: (changes) => layoutScopes(changes, isOsdParam),
  exportNote: addedScreensNote,
  describe: (name, value) => ({ name, value: String(value) }),
  guide: fileGuide(source),
  compareDevice: (device, layout) => {
    const { changes, unsupported } = compareOsd(device, layout)

    return { changes, unsupported: unsupported.map((id) => ELEMENT_LABELS[id]) }
  },
})

export const createModel = (source: string) =>
  createModelFor(availableElements(parseParams(source)), source)

/** The usual choice for HD goggles. All of them show 50 × 18 or more with it. */
const HD_RESOLUTION = 1

const DEFAULT_GRID = { columns: 30, rows: 16 }

/** A parameter file with the defaults of ArduPilot, moved to the grid of the goggles. */
export function createSource(goggles: string): string {
  const initial = new Map<string, number>()

  for (const name of paramNames()) {
    const element = /^OSD1_(\w+)_(?:EN|X|Y)$/.exec(name)?.[1]

    if (element && !(usualElements as string[]).includes(element)) {
      continue
    }

    if (!element && !/^OSD(1)?_/.test(name)) {
      continue
    }

    if (!CUSTOM_SETTINGS.includes(name)) {
      initial.set(name, param(new Map(), name))
    }
  }

  initial.set('OSD_TYPE', isAnalog(goggles) ? OUTPUT.analog : OUTPUT.displayPort)
  initial.set('OSD1_TXT_RES', isAnalog(goggles) ? 0 : HD_RESOLUTION)

  const model = createModelFor(usualElements, '')
  const grid = displayOf(goggles, initial, 1, 'wide')?.visible ?? RESOLUTIONS[HD_RESOLUTION]
  const placed = fitScreen({ model, values: new Map(initial), screen: 1 }, DEFAULT_GRID, grid)

  for (const [name, value] of placed) {
    initial.set(name, value)
  }

  return toSource(initial)
}
