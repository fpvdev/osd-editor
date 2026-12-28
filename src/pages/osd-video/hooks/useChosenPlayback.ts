import { useEffect, useEffectEvent } from 'react'

import { LAST_FRAME, type ChosenTime } from './useChosenTime'
import { exactTime, type Playback } from './usePlayback'

/** About a frame. */
const CHECK_MS = 15

/** Plays only the chosen time. Without a choice it plays everything. */
export function useChosenPlayback(playback: Playback, { range, isChosen }: ChosenTime): Playback {
  const { isPlaying, pause, playFrom, seek, toggle } = playback
  const isLimited = isChosen && isPlaying
  const lastFrame = range.to - LAST_FRAME

  const stopAtEnd = useEffectEvent(() => {
    // Before the video ends, as the next one would begin.
    if (exactTime(playback) >= range.to - LAST_FRAME / 2) {
      pause()
      seek(lastFrame)
    }
  })

  useEffect(() => {
    if (!isLimited) {
      return
    }

    // Unlike the frames of the page, a timer also goes on in a hidden tab.
    const timer = setInterval(() => stopAtEnd(), CHECK_MS)

    return () => clearInterval(timer)
  }, [isLimited])

  if (!isChosen) {
    return playback
  }

  return {
    ...playback,
    seek: (time) => seek(isPlaying ? Math.min(lastFrame, Math.max(range.from, time)) : time),
    toggle: () => {
      const time = exactTime(playback)
      // A seek can end a little before the wanted time.
      const isInside = time >= range.from - LAST_FRAME && time < lastFrame - LAST_FRAME

      if (isPlaying || isInside) {
        toggle()
      } else {
        playFrom(range.from)
      }
    },
  }
}
