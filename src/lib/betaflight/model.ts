import { isNote } from '../cli'
import { loadAnalogFont } from '../font/analog'
import { compareSettings } from '../osd/compareSettings'
import type { Grid } from '../osd/display'
import { layoutScopes } from '../osd/exportScopes'
import { fitScreen } from '../osd/layout'
import { NO_SETTINGS, type OsdModel } from '../osd/model'
import type { Values } from '../values'

import type { ElementId } from './elements'
import {
  BETAFLIGHT_FORMAT,
  elementOfName,
  isOsdSetting,
  packPosition,
  PLACED_ELEMENTS,
  positionName,
  PROFILES,
  unpackPosition,
  valueText,
} from './file'
import { readTexts, settingsOf } from './fileSettings'
import analogFont from './fonts/default.bin?url'
import { displayOf, GOGGLES_OPTIONS } from './goggles'
import { ELEMENT_GROUPS, ELEMENT_LABELS, ELEMENT_LOOKS } from './labels'
import { osdSettings } from './osdSettings'
import { createScene, drawSamples } from './scene'

const SCREENS = PROFILES.map((id) => ({ id, label: `Profile ${id}`, short: String(id) }))

const nameOf = (id: string) => positionName(id as ElementId)
const positionOf = (values: Values, id: string) => unpackPosition(values.get(nameOf(id)) ?? 0)

const elementOf: OsdModel['elementOf'] = (values, profile, id) => {
  const { x, y, look, profiles } = positionOf(values, id)

  return { x, y, look, isEnabled: profiles.includes(profile) }
}

const changeElement: OsdModel['changeElement'] = (values, profile, id, change) => {
  const position = positionOf(values, id)
  const { x, y, look, isEnabled } = { ...elementOf(values, profile, id), ...change }
  const others = position.profiles.filter((other) => other !== profile)
  const profiles = isEnabled ? [...others, profile] : others

  return [[nameOf(id), packPosition({ x, y, look: look ?? position.look, profiles })]]
}

const elementsOf = (values: Values, profile: number) =>
  PLACED_ELEMENTS.map((id) => ({ ...elementOf(values, profile, id), id }))
    .filter(({ isEnabled }) => isEnabled)
    .map(({ id, x, y, look = 0 }) => ({ id, x, y, type: look + 1 }))

/** A diff has only the changed elements, and even the oldest versions have more than this. */
const FULL_DUMP = 50

/** Only a full dump tells which elements the firmware has. */
function availableElements(source: string) {
  const names = new Set(source.match(/\bosd_\w+_pos\b/g))

  return names.size > FULL_DUMP
    ? PLACED_ELEMENTS.filter((id) => names.has(positionName(id)))
    : PLACED_ELEMENTS
}

function describe(name: string, value: number) {
  const id = elementOfName(name)

  if (!id) {
    return { name, value: valueText(name, value) }
  }

  const { x, y, look, profiles } = unpackPosition(value)

  const parts = [
    `${x}, ${y}`,
    ELEMENT_LOOKS[id]?.[look].toLowerCase(),
    profiles.length > 0 ? `profile ${profiles.join(', ')}` : 'off',
  ]

  return { name: ELEMENT_LABELS[id], value: parts.filter(Boolean).join(' · ') }
}

const INITIAL = BETAFLIGHT_FORMAT.parse('')

const isUnused = (name: string, value: number) =>
  elementOfName(name) ? unpackPosition(value).profiles.length === 0 : value === INITIAL.get(name)

export function createModel(source: string): OsdModel {
  const texts = readTexts(source)

  const toLayout = (values: Values, profile: number) => ({
    elements: elementsOf(values, profile),
    settings: settingsOf(values, profile, texts),
  })

  return {
    firmware: 'betaflight',
    format: BETAFLIGHT_FORMAT,
    screens: SCREENS,
    isScreenOn: () => true,
    turnOn: () => [],
    prepareScreen: () => [],
    maxColumn: 63,
    maxRow: 31,
    labels: ELEMENT_LABELS,
    groups: ELEMENT_GROUPS,
    background: new Set(['ARTIFICIAL_HORIZON', 'CAMERA_FRAME']),
    fixed: new Set(),
    looks: ELEMENT_LOOKS,
    hasSharedPositions: true,
    elements: availableElements(source),
    nameOf: (_, id) => nameOf(id),
    elementOf,
    changeElement,
    copyScreen: (values, from, to) =>
      PLACED_ELEMENTS.flatMap((id) =>
        changeElement(values, to, id, { isEnabled: elementOf(values, from, id).isEnabled }),
      ),
    drawSamples: (values, profile) => drawSamples(toLayout(values, profile), texts.readings),
    createScene: (values, profile, sceneId, display) =>
      createScene(toLayout(values, profile), sceneId, display, texts.readings),
    goggles: GOGGLES_OPTIONS,
    displayOf: (goggles, _, __, camera) => displayOf(goggles, camera),
    gridOf: () => null,
    symbolSet: () => 'betaflight',
    analogFonts: {
      options: [{ id: 0, label: 'Betaflight default' }],
      description:
        'Betaflight Configurator writes the font to the OSD chip. Choose the same one here.',
      fileHint: 'MCM that you upload with Betaflight Configurator',
      load: () => loadAnalogFont(analogFont),
      selected: () => 0,
      select: () => [],
    },
    settings: osdSettings,
    screenSettings: () => NO_SETTINGS,
    warnings: () => [],
    note: () =>
      'An element has the same place in all profiles. A profile only chooses which ones are on.',
    symbolsHint: 'Choose another font.',
    isOsdSetting,
    exportScopes: (changes) => layoutScopes(changes, isOsdSetting),
    exportNote: () => null,
    describe,
    guide: {
      extension: 'txt',
      unit: 'setting',
      text: 'Paste the text into the CLI tab of Betaflight Configurator. It saves and restarts at the end.',
      isPasted: true,
    },
    compareDevice: (device, layout) =>
      compareSettings(device, layout, {
        isOsdSetting: (name) => isOsdSetting(name) && !isNote(name),
        isUnused,
        labelOf: (name, value) => describe(name, value).name,
      }),
  }
}

const STARTER_GRID: Grid = { columns: 30, rows: 16 }

/** Betaflight shows only the warnings until the pilot turns on more. */
const STARTER: Partial<Record<ElementId, [x: number, y: number]>> = {
  LINK_QUALITY: [1, 1],
  FLYMODE: [25, 1],
  ITEM_TIMER_2: [23, 2],
  AVG_CELL_VOLTAGE: [1, 13],
  MAIN_BATT_VOLTAGE: [1, 14],
  CRAFT_NAME: [12, 14],
  CURRENT_DRAW: [22, 13],
  MAH_DRAWN: [23, 14],
}

/** Counted from the center, as in the defaults of Betaflight. */
const CENTERED: Partial<Record<ElementId, [x: number, y: number]>> = {
  CROSSHAIRS: [-2, -1],
  ARTIFICIAL_HORIZON: [-1, -5],
  WARNINGS: [-6, 3],
}

const FIRST_PROFILE = 1

/** A simple layout for the goggles in the first profile. */
export function createSource(goggles: string): string {
  const model = createModel('')
  const grid = displayOf(goggles, 'wide').visible

  const place = (values: Values, id: string, x: number, y: number) =>
    changeElement(values, FIRST_PROFILE, id, { x, y, isEnabled: true })

  const chosen = GOGGLES_OPTIONS.choose(goggles)
  const values = new Map([...BETAFLIGHT_FORMAT.parse(''), ...chosen])
  const starter = Object.entries(STARTER).flatMap(([id, [x, y]]) => place(values, id, x, y))
  const started = new Map([...values, ...starter])

  const fitted = fitScreen({ model, values: started, screen: FIRST_PROFILE }, STARTER_GRID, grid)

  const centered = Object.entries(CENTERED).flatMap(([id, [x, y]]) =>
    place(values, id, Math.floor(grid.columns / 2) + x, Math.floor(grid.rows / 2) + y),
  )

  return BETAFLIGHT_FORMAT.write(
    '',
    new Map([
      ...chosen,
      ['osd_units', values.get('osd_units')!],
      ...starter,
      ...fitted,
      ...centered,
    ]),
  )
}
