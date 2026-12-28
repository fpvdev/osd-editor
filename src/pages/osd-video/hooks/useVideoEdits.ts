import { useEffect, useMemo } from 'react'

import { useHistory } from '@/hooks/useHistory'
import { mapHistory } from '@/lib/history'
import type { ParamFile } from '@/lib/paramFiles'
import { applyChanges, type Changes, type ValueFormat, type Values } from '@/lib/values'
import { isCustomSetting, readCustom, writeCustom } from '@/lib/video/customElements'
import type { Timing } from '@/lib/video/recording'

import {
  isSameSettings,
  readSettings,
  writeSettings,
  type Settings,
  type VideoSettings,
} from '../videoSettings'

interface VideoState {
  /** What is changed in the layout. */
  changes: Values
  /** Null until it is chosen. */
  timing: Timing | null
  settings: Settings
}

/** The layout, the time shift and the settings of the video have one history. */
export function useVideoEdits(layout: ParamFile, format: ValueFormat) {
  const { source } = layout

  const { history, change, step, canUndo, canRedo } = useHistory<VideoState>(() => {
    const settings = readSettings()

    return mapHistory(layout.history, (changes) => ({ changes, timing: null, settings }))
  })

  const { changes, timing, settings } = history.present
  const base = useMemo(() => format.parse(source), [format, source])
  const custom = useMemo(() => readCustom(settings.custom), [settings.custom])

  const params: Values = useMemo(
    () => new Map([...base, ...changes, ...custom]),
    [base, changes, custom],
  )

  useEffect(() => writeSettings(settings), [settings])

  const apply = (added: Changes, mergeKey?: string) => {
    if (added.some(([name, value]) => params.get(name) !== value)) {
      const ofFirmware = added.filter(([name]) => !isCustomSetting(name))
      const ofVideo = added.filter(([name]) => isCustomSetting(name))

      change(
        (present) => ({
          ...present,
          changes: applyChanges(base, present.changes, ofFirmware),
          settings: {
            ...present.settings,
            custom: writeCustom(new Map([...readCustom(present.settings.custom), ...ofVideo])),
          },
        }),
        mergeKey,
      )
    }
  }

  const setTiming = (next: Timing, mergeKey?: string) => {
    if (next.shift !== timing?.shift || next.drift !== timing.drift) {
      change((present) => ({ ...present, timing: next }), mergeKey)
    }
  }

  const changeSettings = (added: Partial<Settings>) => {
    if (!isSameSettings(settings, { ...settings, ...added })) {
      change(
        (present) => ({ ...present, settings: { ...present.settings, ...added } }),
        Object.keys(added).join(),
      )
    }
  }

  const videoSettings: VideoSettings = { settings, change: changeSettings }

  return { params, changes, timing, videoSettings, apply, setTiming, step, canUndo, canRedo }
}
