import { useEffect, useMemo } from 'react'

import { useHistory } from '@/hooks/useHistory'
import type { ChosenFont } from '@/hooks/useViewFont'
import type { LoadedFont } from '@/lib/font/load'
import { startHistory } from '@/lib/history'
import type { ParamFile } from '@/lib/paramFiles'
import { applyChanges, type Changes, type ValueFormat, type Values } from '@/lib/values'
import type { Range } from '@/lib/video/pieces'
import type { Timing } from '@/lib/video/recording'

import {
  isSameSettings,
  readSettings,
  writeSettings,
  type Settings,
  type VideoSettings,
} from '../videoSettings'

interface ChosenRange {
  /** The clips that were shown. */
  clips: string
  range: Range
}

interface VideoState {
  layout: ParamFile
  /** What is changed in the layout, together with its custom elements. */
  changes: Values
  /** Null until it is chosen. */
  timing: Timing | null
  /** Null for all of the time. */
  chosenTime: ChosenRange | null
  font: ChosenFont
  /** Null for the same screens as in the flight. */
  screen: string | null
  settings: Settings
}

/** What an opened layout begins with. */
export const layoutChanges = ({ custom, history }: ParamFile): Values =>
  new Map([...(custom ?? []), ...history.present])

/** All that changes the saved video has one history. */
export function useVideoEdits(first: ParamFile, format: ValueFormat) {
  const { history, stepped, change, step, canUndo, canRedo } = useHistory<VideoState>(() =>
    startHistory({
      layout: first,
      changes: layoutChanges(first),
      timing: null,
      chosenTime: null,
      font: undefined,
      screen: null,
      settings: readSettings(),
    }),
  )

  const { layout, changes, timing, chosenTime, font, screen, settings } = history.present
  const base = useMemo(() => format.parse(layout.source), [format, layout.source])

  const params: Values = useMemo(() => new Map([...base, ...changes]), [base, changes])

  /** Another layout has other elements, and not the same ones that were changed. */
  const steppedFrom: Values | null = useMemo(() => {
    if (!stepped) {
      return null
    }

    return stepped.from.layout === layout ? new Map([...base, ...stepped.from.changes]) : params
  }, [stepped, layout, base, params])

  useEffect(() => writeSettings(settings), [settings])

  const update = (added: Partial<VideoState>, mergeKey?: string) =>
    change((present) => ({ ...present, ...added }), mergeKey)

  const apply = (added: Changes, mergeKey?: string) => {
    if (added.some(([name, value]) => params.get(name) !== value)) {
      change(
        (present) => ({ ...present, changes: applyChanges(base, present.changes, added) }),
        mergeKey,
      )
    }
  }

  const openLayout = (next: ParamFile) => update({ layout: next, changes: layoutChanges(next) })

  const setTiming = (next: Timing, mergeKey?: string) => {
    if (next.shift !== timing?.shift || next.drift !== timing.drift) {
      update({ timing: next }, mergeKey)
    }
  }

  const chooseTime = (next: ChosenRange | null, mergeKey?: string) => {
    const isSame =
      next?.clips === chosenTime?.clips &&
      next?.range.from === chosenTime?.range.from &&
      next?.range.to === chosenTime?.range.to

    if (!isSame) {
      update({ chosenTime: next }, mergeKey)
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

  return {
    layout,
    changes,
    params,
    /** The parameters before the last undo or redo. */
    steppedFrom,
    timing,
    chosenTime,
    font,
    screen,
    videoSettings,
    apply,
    openLayout,
    setTiming,
    chooseTime,
    chooseFont: (next: LoadedFont | null) => update({ font: next }),
    chooseScreen: (next: string | null) => update({ screen: next }),
    step,
    canUndo,
    canRedo,
  }
}

export type VideoEdits = ReturnType<typeof useVideoEdits>
