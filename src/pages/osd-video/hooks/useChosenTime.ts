import { useRef, useState } from 'react'

import { startOf, type Clip } from '@/lib/video/clips'
import type { Range } from '@/lib/video/pieces'

import { exactTime, type Playback } from './usePlayback'

export type Edge = keyof Range

/** The shortest time that can be chosen, in seconds. */
export const MIN_LENGTH = 0.5
/** The end is right after the last frame, which is the one to show. */
export const LAST_FRAME = 0.05

/** The part of the shown clips that will be saved. */
export function useChosenTime(clips: Clip[], playback: Playback) {
  const [stored, setStored] = useState<{ clips: string; range: Range } | null>(null)
  /** Where the playhead stays while the picture shows an edge. */
  const [heldTime, setHeldTime] = useState<number | null>(null)
  const held = useRef<number | null>(null)
  const duration = startOf(clips, clips.length)
  const shown = clips.map(({ label }) => label).join()
  const chosen = stored?.clips === shown ? stored.range : null
  const range = chosen ?? { from: 0, to: duration }

  const move = (edge: Edge, time: number) => {
    const next =
      edge === 'from'
        ? { from: Math.min(range.to - MIN_LENGTH, Math.max(0, time)), to: range.to }
        : { from: range.from, to: Math.max(range.from + MIN_LENGTH, Math.min(duration, time)) }

    const isWhole = next.from === 0 && next.to === duration

    setStored(isWhole ? null : { clips: shown, range: next })

    return next
  }

  const hold = (time: number | null) => {
    held.current = time
    setHeldTime(time)
  }

  const drag = (edge: Edge, time: number) => {
    const next = move(edge, time)

    if (held.current === null) {
      playback.pause()
      hold(exactTime(playback))
    }

    playback.seek(edge === 'from' ? next.from : next.to - LAST_FRAME)
  }

  const release = () => {
    if (held.current !== null) {
      playback.seek(held.current)
      hold(null)
    }
  }

  return {
    range,
    /** Otherwise it is all of the time. */
    isChosen: chosen !== null,
    heldTime,
    move,
    /** Moves an edge and shows its frame until the release. */
    drag,
    release,
    reset: () => setStored(null),
  }
}

export type ChosenTime = ReturnType<typeof useChosenTime>
