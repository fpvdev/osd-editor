import { readStored, writeStored } from '@/hooks/useStoredChoice'

const STORED_AS = {
  frame: 'video-frame',
  crop: 'video-crop',
  margin: 'video-margin',
  smooth: 'video-smooth-horizon',
  maxAltitude: 'video-max-altitude',
  custom: 'video-custom-elements',
}

type SettingName = keyof typeof STORED_AS

/** The choices for the saved video, as they are kept in the browser. */
export type Settings = Record<SettingName, string | null>

export interface VideoSettings {
  settings: Settings
  change: (changes: Partial<Settings>) => void
}

const NAMES = Object.keys(STORED_AS) as SettingName[]

export const readSettings = () =>
  Object.fromEntries(NAMES.map((name) => [name, readStored(STORED_AS[name])])) as Settings

export function writeSettings(settings: Settings) {
  for (const name of NAMES) {
    writeStored(STORED_AS[name], settings[name])
  }
}

export const isSameSettings = (a: Settings, b: Settings) =>
  NAMES.every((name) => a[name] === b[name])
