import { useRef, useState } from 'react'

import { startOf, type Clip } from '@/lib/video/clips'
import type { Range } from '@/lib/video/pieces'

import type { PictureEdits } from './usePictureEdits'
import { exactTime, type Playback } from './usePlayback'

export type Edge = keyof Range

/** The shortest time that can be chosen, in seconds. */
export const MIN_LENGTH = 0.5
/** The end is right after the last frame, which is the one to show. */
export const LAST_FRAME = 0.05

interface Drag {
  edge: Edge
  range: Range
  /** Where the playhead stays while the picture shows the edge. */
  heldTime: number
}

/** The part of the shown clips that will be saved. */
export function useChosenTime(
  clips: Clip[],
  playback: Playback,
  { chosenTime: stored, chooseTime }: Pick<PictureEdits, 'chosenTime' | 'chooseTime'>,
) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const latestDrag = useRef<Drag | null>(null)
  const duration = startOf(clips, clips.length)
  const shown = clips.map(({ label }) => label).join()
  const chosen = drag?.range ?? (stored?.clips === shown ? stored.range : null)
  const range = chosen ?? { from: 0, to: duration }
  const isWhole = ({ from, to }: Range) => from === 0 && to === duration

  const withEdge = (edge: Edge, time: number): Range =>
    edge === 'from'
      ? { from: Math.min(range.to - MIN_LENGTH, Math.max(0, time)), to: range.to }
      : { from: range.from, to: Math.max(range.from + MIN_LENGTH, Math.min(duration, time)) }

  const choose = (edge: Edge, next: Range) =>
    chooseTime(isWhole(next) ? null : { clips: shown, range: next }, `chosen ${edge}`)

  const updateDrag = (next: Drag | null) => {
    latestDrag.current = next
    setDrag(next)
  }

  return {
    range,
    /** Otherwise it is all of the time. */
    isChosen: chosen !== null && !isWhole(chosen),
    /** Null when the picture shows the playhead. */
    heldTime: drag && drag.heldTime,
    move: (edge: Edge, time: number) => choose(edge, withEdge(edge, time)),
    /** Shows the frame of an edge until the release. Only then it is a step of the history. */
    drag: (edge: Edge, time: number) => {
      const next = withEdge(edge, time)

      if (!latestDrag.current) {
        playback.pause()
      }

      updateDrag({
        edge,
        range: next,
        heldTime: latestDrag.current?.heldTime ?? exactTime(playback),
      })

      playback.seek(edge === 'from' ? next.from : next.to - LAST_FRAME)
    },
    release: () => {
      const dropped = latestDrag.current

      if (dropped) {
        choose(dropped.edge, dropped.range)
        playback.seek(dropped.heldTime)
        updateDrag(null)
      }
    },
    reset: () => chooseTime(null),
  }
}

export type ChosenTime = ReturnType<typeof useChosenTime>
