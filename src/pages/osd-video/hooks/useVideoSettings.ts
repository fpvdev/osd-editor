import { useEffect, useState } from 'react'

import { readStored, writeStored } from '@/hooks/useStoredChoice'
import type { Changes, Values } from '@/lib/values'

/** The settings are kept next to the parameters, so that both have one history. */
const SETTINGS = 'video settings'

const STORED_AS = {
  frame: 'video-frame',
  crop: 'video-crop',
  margin: 'video-margin',
  smooth: 'video-smooth-horizon',
  maxAltitude: 'video-max-altitude',
}

type SettingName = keyof typeof STORED_AS
type Settings = Record<SettingName, string | null>

const NAMES = Object.keys(STORED_AS) as SettingName[]

const readSettings = () =>
  Object.fromEntries(NAMES.map((name) => [name, readStored(STORED_AS[name])])) as Settings

/** The choices for the saved video. They stay in the browser and can be undone. */
export function useVideoSettings(
  params: Values,
  apply: (changes: Changes, mergeKey?: string) => void,
) {
  // The history keeps only numbers, so it gets the place of the settings in this list.
  const [versions, setVersions] = useState(() => [readSettings()])
  const settings = versions[params.get(SETTINGS) ?? 0]

  useEffect(() => {
    for (const name of NAMES) {
      writeStored(STORED_AS[name], settings[name])
    }
  }, [settings])

  const change = (changes: Partial<Settings>) => {
    const next = { ...settings, ...changes }

    if (NAMES.every((name) => next[name] === settings[name])) {
      return
    }

    setVersions([...versions, next])
    apply([[SETTINGS, versions.length]], Object.keys(changes).join())
  }

  return { settings, change }
}

export type VideoSettings = ReturnType<typeof useVideoSettings>
