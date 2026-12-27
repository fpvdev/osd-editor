import { loadAnalogFont } from '../font/analog'
import { compareSettings } from '../osd/compareSettings'
import type { Grid } from '../osd/display'
import { layoutScopes } from '../osd/exportScopes'
import { fitScreen } from '../osd/layout'
import { NO_SETTINGS, type OsdModel } from '../osd/model'
import type { Values } from '../values'

import { ELEMENT_IDS, type ElementId } from './elements'
import {
  INAV_FORMAT,
  isOsdSetting,
  layoutName,
  LAYOUTS,
  packPosition,
  readLayoutName,
  unpackPosition,
  valueText,
} from './file'
import { readTexts, settingsOf } from './fileSettings'
import analogFont from './fonts/default.bin?url'
import { displayOf, GOGGLES_OPTIONS } from './goggles'
import { ELEMENT_GROUPS, ELEMENT_LABELS } from './labels'
import { osdSettings } from './osdSettings'
import { createScene, drawSamples } from './scene'

const SCREENS = LAYOUTS.map((id) => ({
  id,
  label: id === 0 ? 'Main layout' : `Layout ${id}`,
  short: id === 0 ? 'Main' : String(id),
}))

const elementName = (layout: number, id: string) =>
  layoutName(layout, (ELEMENT_IDS as readonly string[]).indexOf(id))

const elementOf = (values: Values, layout: number, id: string) =>
  unpackPosition(values.get(elementName(layout, id)) ?? 0)

const changeElement: OsdModel['changeElement'] = (values, layout, id, change) => {
  const { x, y, isEnabled } = { ...elementOf(values, layout, id), ...change }

  return [[elementName(layout, id), packPosition(x, y, isEnabled)]]
}

const layoutOf = (values: Values, layout: number) =>
  ELEMENT_IDS.filter((id) => elementOf(values, layout, id).isEnabled).map((id) => ({
    ...elementOf(values, layout, id),
    id,
  }))

/** Even the oldest versions have more elements, so fewer lines are not a full dump. */
const FULL_DUMP = 100

/** New versions add elements to the end, and only a full dump tells how many there are. */
function availableElements(source: string): readonly ElementId[] {
  const count = source.match(/^\s*osd_layout\s+0\s/gm)?.length ?? 0

  return count > FULL_DUMP ? ELEMENT_IDS.slice(0, count) : ELEMENT_IDS
}

function describe(name: string, value: number) {
  const place = readLayoutName(name)

  if (!place) {
    return { name, value: valueText(name, value) }
  }

  const { x, y, isEnabled } = unpackPosition(value)
  const label = ELEMENT_LABELS[ELEMENT_IDS[place.item]]

  return {
    name: `${SCREENS[place.layout].label}: ${label}`,
    value: isEnabled ? `${x}, ${y}` : 'off',
  }
}

const INITIAL = INAV_FORMAT.parse('')

const isUnused = (name: string, value: number) =>
  readLayoutName(name) ? !unpackPosition(value).isEnabled : value === INITIAL.get(name)

export function createModel(source: string): OsdModel {
  const texts = readTexts(source)

  const toLayout = (values: Values, layout: number) => ({
    elements: layoutOf(values, layout),
    settings: settingsOf(values, texts),
  })

  return {
    firmware: 'inav',
    format: INAV_FORMAT,
    screens: SCREENS,
    isScreenOn: () => true,
    turnOn: () => [],
    prepareScreen: () => [],
    maxColumn: 63,
    maxRow: 63,
    looks: {},
    hasSharedPositions: false,
    labels: ELEMENT_LABELS,
    groups: ELEMENT_GROUPS,
    background: new Set(['ARTIFICIAL_HORIZON', 'MAP_NORTH', 'MAP_TAKEOFF', 'RADAR']),
    fixed: new Set([
      ...['CROSSHAIRS', 'ARTIFICIAL_HORIZON', 'HORIZON_SIDEBARS'],
      ...['MAP_NORTH', 'MAP_TAKEOFF', 'RADAR'],
    ]),
    elements: [...availableElements(source)],
    nameOf: elementName,
    elementOf,
    changeElement,
    copyScreen: (values, from, to) =>
      ELEMENT_IDS.flatMap((id) => changeElement(values, to, id, elementOf(values, from, id))),
    drawSamples: (values, layout, display) =>
      drawSamples(toLayout(values, layout), display, texts.readings),
    createScene: (values, layout, sceneId, display) =>
      createScene(toLayout(values, layout), sceneId, display, texts.readings),
    goggles: GOGGLES_OPTIONS,
    displayOf: (goggles, _, __, camera) => displayOf(goggles, camera),
    gridOf: () => null,
    symbolSet: (values) =>
      settingsOf(values, texts).symbols === 'betaflight' ? 'betaflight' : 'inav',
    analogFonts: {
      options: [{ id: 0, label: 'INAV default' }],
      description: 'INAV Configurator writes the font to the OSD chip. Choose the same one here.',
      fileHint: 'MCM that you upload with INAV Configurator',
      load: () => loadAnalogFont(analogFont),
      selected: () => 0,
      select: () => [],
    },
    settings: osdSettings,
    screenSettings: () => NO_SETTINGS,
    warnings: () => [],
    note: () => null,
    symbolsHint: 'Change the goggles or choose another font.',
    isOsdSetting,
    exportScopes: (changes) => layoutScopes(changes, isOsdSetting),
    exportNote: () => null,
    describe,
    guide: {
      extension: 'txt',
      unit: 'setting',
      text: 'Paste the text into the CLI tab of INAV Configurator. It saves and restarts at the end.',
      isPasted: true,
    },
    compareDevice: (device, layout) =>
      compareSettings(device, layout, {
        isOsdSetting,
        isUnused,
        labelOf: (name, value) => describe(name, value).name,
      }),
  }
}

const DEFAULT_GRID: Grid = { columns: 30, rows: 16 }

/** The main layout with the defaults of INAV, moved to the grid of the goggles. */
export function createSource(goggles: string): string {
  const model = createModel('')
  const initial = INAV_FORMAT.parse('')
  const values = new Map([...initial, ...GOGGLES_OPTIONS.choose(goggles)])
  const grid = displayOf(goggles, 'wide').visible
  const placed = new Map([
    ...values,
    ...fitScreen({ model, values, screen: 0 }, DEFAULT_GRID, grid),
  ])
  const names = ['osd_video_system', 'osd_units', ...ELEMENT_IDS.map((_, i) => layoutName(0, i))]

  return INAV_FORMAT.write('', new Map(names.map((name) => [name, placed.get(name)!])))
}
