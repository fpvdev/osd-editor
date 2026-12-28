import { useEffect, useMemo } from 'react'

import { useHistory } from '@/hooks/useHistory'
import { mapHistory } from '@/lib/history'
import type { ParamFile } from '@/lib/paramFiles'
import { applyChanges, type Changes, type ValueFormat, type Values } from '@/lib/values'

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
  /** By how many seconds the OSD is later than expected. Null until it is chosen. */
  shift: number | null
  settings: Settings
}

/** The layout, the time shift and the settings of the video have one history. */
export function useVideoEdits(layout: ParamFile, format: ValueFormat) {
  const { source } = layout

  const { history, change, step, canUndo, canRedo } = useHistory<VideoState>(() => {
    const settings = readSettings()

    return mapHistory(layout.history, (changes) => ({ changes, shift: null, settings }))
  })

  const { changes, shift, settings } = history.present
  const base = useMemo(() => format.parse(source), [format, source])
  const params: Values = useMemo(() => new Map([...base, ...changes]), [base, changes])

  useEffect(() => writeSettings(settings), [settings])

  const apply = (added: Changes, mergeKey?: string) => {
    if (added.some(([name, value]) => params.get(name) !== value)) {
      change(
        (present) => ({ ...present, changes: applyChanges(base, present.changes, added) }),
        mergeKey,
      )
    }
  }

  const setShift = (next: number, mergeKey?: string) => {
    if (next !== shift) {
      change((present) => ({ ...present, shift: next }), mergeKey)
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

  return { params, changes, shift, videoSettings, apply, setShift, step, canUndo, canRedo }
}
