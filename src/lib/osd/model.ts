import type { GlyphSet } from '../font/types'
import type { Firmware } from '../symbols'
import type { Changes, FileGuide, ValueFormat, Values } from '../values'

import type { DeviceDifferences } from './compareSettings'
import type { Area, CameraId, Display, DrawnElement, Grid } from './display'
import type { ExportScope } from './exportScopes'
import type { Measures } from './layout'
import type { Scene } from './scene'
import type { SceneId } from './scenes'
import type { SpeedUnit } from './speedUnits'

export interface ElementState {
  isEnabled: boolean
  x: number
  y: number
  /** The number of the look, for elements that have several. */
  look?: number
}

export interface Option {
  id: string
  label: string
}

/** A choice of a few options that are easier to see than to read. */
export interface IconSetting extends Setting<string> {
  options: readonly (Option & { icon: OptionIcon })[]
}

export type OptionIcon = 'dot' | 'plane' | 'quad' | 'round' | 'square' | 'north' | 'heading'

interface Setting<T> {
  /** The name in the firmware. */
  name: string
  label: string
  value: T
  change: (value: T) => Changes
}

export interface ChoiceSetting extends Setting<string> {
  options: readonly Option[]
  /** Shown when the value is not among the options. */
  placeholder?: string
  note?: string
}

export interface NumberSetting extends Setting<number> {
  min: number
  max: number
  isInteger?: boolean
}

export type CheckSetting = Setting<boolean>

/** The look of one part of an element. */
export interface PartSetting {
  name: string
  label: string
  part:
    | 'dot'
    | 'frame'
    | 'path'
    | 'home'
    | 'waypoint'
    | 'background'
    | 'map'
    | 'outline'
    | 'needle'
    | 'ticks'
    | 'wings'
    | 'sky'
    | 'ground'
  /** Percent. */
  opacity?: NumberSetting
  /** Pixels of the picture. */
  width?: NumberSetting
  /** The part is not shown now. */
  isDisabled?: boolean
}

/** The color is written as #rrggbb. */
export type ColorSetting = PartSetting & Setting<string>

export interface OsdSettings {
  choices: ChoiceSetting[]
  numbers: NumberSetting[]
  checks: CheckSetting[]
}

export interface CustomSettings {
  /** Null when nothing is changed. */
  reset: Changes | null
  choices: ChoiceSetting[]
  icons: IconSetting[]
  checks: CheckSetting[]
  size: NumberSetting
  /** A map has its own colors, so only its opacity can be chosen. */
  colors: (ColorSetting | PartSetting)[]
  /** Shown as icons. */
  toggles: CheckSetting[]
}

/** The first and the last place that an element can take. */
export interface Places {
  first: { x: number; y: number }
  last: { x: number; y: number }
}

/** Elements that no firmware has. They share their settings. */
export interface CustomElements {
  ids: ReadonlySet<string>
  /** They can go beyond the edges of the screen. */
  placesOf: (values: Values) => Places
  /** The cells on the display, also the ones beyond its edges. */
  areaOf: (values: Values, id: string) => Area
  /** Tells whether the shared settings are different. */
  isRestyled: (before: Values, values: Values) => boolean
  settings: (values: Values) => CustomSettings
}

/** One of the screens, layouts or profiles that the pilot switches between. */
export interface ScreenInfo {
  id: number
  label: string
  /** For narrow displays. */
  short: string
}

export interface AnalogFonts {
  options: { id: number; label: string }[]
  description: string
  /** Where a file with another font comes from. */
  fileHint: string
  load: (id: number) => Promise<GlyphSet>
  selected: (values: Values) => number
  /** Empty when the flight controller does not keep the choice. */
  select: (id: number) => Changes
}

export interface GogglesOptions {
  options: readonly Option[]
  /** The settings of the video, which belong to the goggles and not to the layout. */
  settings: string[]
  /** Modes that few people need. They can still be chosen in the editor. */
  hiddenForNew: string[]
  isAnalog: (id: string) => boolean
  /** Whether the values are for analog video. */
  isAnalogLayout: (values: Values) => boolean
  /** The goggles in the values. Null when the firmware does not know them. */
  chosen: (values: Values) => string | null
  /** Names the video of the values in a few words. */
  summary: (values: Values) => string
  choose: (id: string) => Changes
}

/** What the preview shows and what the goggles would do with it. */
export interface ScreenState {
  values: Values
  screen: number
  measures: Measures
  /** Whether the goggles can show the grid of the screen. */
  isSupported: boolean
  isAnalog: boolean
}

/** The elements of an OSD and what can be changed in them. */
export interface ElementModel {
  screens: ScreenInfo[]
  /** The largest position that the firmware takes. */
  maxColumn: number
  maxRow: number
  labels: Record<string, string>
  groups: { label: string; ids: string[] }[]
  /** Elements that are meant to be behind or over the others. */
  background: ReadonlySet<string>
  /** Elements that the firmware always draws at the same place. */
  fixed: ReadonlySet<string>
  /** The names of the looks that an element can have. */
  looks: Record<string, string[]>
  /** An element has the same place on all screens, and the screens only turn it on. */
  hasSharedPositions: boolean
  /** The elements that the firmware of the file has. */
  elements: string[]
  /** The ids say nothing to the user, so the search leaves them out. */
  hasInternalIds?: boolean
  custom?: CustomElements[]
  nameOf: (screen: number, id: string) => string
  elementOf: (values: Values, screen: number, id: string) => ElementState
  changeElement: (
    values: Values,
    screen: number,
    id: string,
    change: Partial<ElementState>,
  ) => Changes
  /** Moments of the flight, which together show how large the elements become. */
  drawSamples: (values: Values, screen: number, display: Display) => Iterable<DrawnElement[]>
}

/** Everything the editor has to know about the OSD of a firmware and an opened file. */
export interface OsdModel extends ElementModel {
  firmware: Firmware
  format: ValueFormat
  isScreenOn: (values: Values, screen: number) => boolean
  turnOn: (screen: number) => Changes
  /** Makes a screen ready for the elements of another layout. */
  prepareScreen: (values: Values, screen: number) => Changes
  copyScreen: (values: Values, from: number, to: number) => Changes
  createScene: (values: Values, screen: number, scene: SceneId, display: Display) => Scene
  goggles: GogglesOptions
  /** Returns null when the goggles do not support the grid of the screen. */
  displayOf: (goggles: string, values: Values, screen: number, camera: CameraId) => Display | null
  /** The grid that the values give to a screen. */
  gridOf: (values: Values, screen: number) => Grid | null
  /** The firmware whose font the goggles need. */
  symbolSet: (values: Values) => Firmware
  /** Whether the altitude is in feet and not in meters. */
  isInFeet: (values: Values) => boolean
  speedUnit: (values: Values) => SpeedUnit
  analogFonts: AnalogFonts
  settings: (values: Values, isAnalog: boolean) => OsdSettings
  screenSettings: (values: Values, screen: number, isAnalog: boolean) => OsdSettings
  /** What keeps the goggles from showing the screen like the preview. */
  warnings: (state: ScreenState) => string[]
  note: (state: ScreenState) => string | null
  /** Where the font of the preview does not have the symbols of the values. */
  symbolsHint: string
  isOsdSetting: (name: string) => boolean
  exportScopes: (changes: Values) => ExportScope[]
  exportNote: (base: Values, changes: Values) => string | null
  /** The name and the value of a change, as the user reads them. */
  describe: (name: string, value: number) => { name: string; value: string }
  guide: FileGuide
  /** What a flight controller needs to get the layout. */
  compareDevice: (device: Values, layout: Values) => DeviceDifferences
}

/** The grids that layouts are made for, the smallest first. */
export const GRIDS: Grid[] = [
  { columns: 30, rows: 16 },
  { columns: 50, rows: 18 },
  { columns: 53, rows: 20 },
  { columns: 60, rows: 22 },
]

export const gridLabel = ({ columns, rows }: Grid) => `${columns} × ${rows}`

export const NO_SETTINGS: OsdSettings = { choices: [], numbers: [], checks: [] }
