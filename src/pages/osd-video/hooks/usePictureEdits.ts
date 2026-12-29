import { useEffect } from 'react'

import type { ChosenFont } from '@/hooks/useViewFont'
import type { LoadedFont } from '@/lib/font/load'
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

/** What can be changed with any OSD over the video. */
export interface PictureState {
  /** Null until it is chosen. */
  timing: Timing | null
  /** Null for all of the time. */
  chosenTime: ChosenRange | null
  font: ChosenFont
  settings: Settings
}

export const startPicture = (): PictureState => ({
  timing: null,
  chosenTime: null,
  font: undefined,
  settings: readSettings(),
})

/** Changes the picture as steps of a history, which can have more in its state. */
export function usePictureEdits<T extends PictureState>(
  present: T,
  change: (update: (present: T) => T, mergeKey?: string) => void,
) {
  const { timing, chosenTime, font, settings } = present

  useEffect(() => writeSettings(settings), [settings])

  const update = (added: Partial<PictureState>, mergeKey?: string) =>
    change((current) => ({ ...current, ...added }), mergeKey)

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
        (current) => ({ ...current, settings: { ...current.settings, ...added } }),
        Object.keys(added).join(),
      )
    }
  }

  const videoSettings: VideoSettings = { settings, change: changeSettings }

  return {
    timing,
    chosenTime,
    font,
    videoSettings,
    setTiming,
    chooseTime,
    chooseFont: (next: LoadedFont | null) => update({ font: next }),
  }
}

export type PictureEdits = ReturnType<typeof usePictureEdits>
