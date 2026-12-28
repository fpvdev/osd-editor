import { useEffect, useEffectEvent, useRef, useState } from 'react'

import type { FlightLog } from '@/lib/log/flightLog'
import { VideoError } from '@/lib/video/boxes'
import type { Clip } from '@/lib/video/clips'
import { logRate, recordingStartOf } from '@/lib/video/recording'
import { matchVideo, type MatchSource } from '@/lib/video/sync/matchVideo'

interface FoundRecording {
  /** The time of the log when the first clip begins. */
  recordingStart: number
  /** By which part the clock of the log is faster than expected. */
  drift: number
  source: MatchSource
}

export type MatchState =
  | { status: 'idle' }
  | ({ status: 'found' } & FoundRecording)
  | { status: 'comparing'; progress: number }
  | { status: 'failed'; reason: string }

type OnFound = (found: FoundRecording) => void

const NOT_FOUND = 'No clear match. It needs a clean video with turns.'

async function matchClips(
  clips: Clip[],
  flight: FlightLog,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
) {
  for (const [i, clip] of clips.entries()) {
    const found = await matchVideo({
      video: clip.video,
      flight,
      rate: logRate(clip, flight.clockRate),
      signal,
      onProgress: (progress) => onProgress((i + progress) / clips.length),
    })

    if (found !== null) {
      const { start, drift, source } = found
      const clockRate = flight.clockRate * (1 + drift)

      return { recordingStart: recordingStartOf(clip, clockRate, start), drift, source }
    }
  }

  return null
}

/** Finds the place of the video in the log by how the camera rolls. The first search starts at once. */
export function useMotionMatch(clips: Clip[], flight: FlightLog, onFirstFound: OnFound) {
  const [state, setState] = useState<MatchState>({ status: 'comparing', progress: 0 })
  const running = useRef<AbortController | null>(null)

  const run = async (ordered: Clip[], onFound: OnFound) => {
    const controller = new AbortController()
    const { signal } = controller

    const show = (next: MatchState) => {
      if (!signal.aborted) {
        setState(next)
      }
    }

    running.current?.abort()
    running.current = controller

    try {
      const match = await matchClips(
        ordered,
        flight,
        (progress) => show({ status: 'comparing', progress }),
        signal,
      )

      signal.throwIfAborted()

      if (match === null) {
        show({ status: 'failed', reason: NOT_FOUND })
      } else {
        show({ status: 'found', ...match })
        onFound(match)
      }
    } catch (cause) {
      const reason =
        cause instanceof VideoError ? cause.message : 'The browser could not read this video.'

      show({ status: 'failed', reason })
    }
  }

  const runFirst = useEffectEvent(() => void run(clips, onFirstFound))

  useEffect(() => {
    runFirst()

    return () => running.current?.abort()
  }, [])

  return {
    state,
    /** Begins with the clip that is open. */
    start: (clip: Clip, onFound: OnFound) => {
      setState({ status: 'comparing', progress: 0 })
      void run([clip, ...clips.filter((other) => other !== clip)], onFound)
    },
    cancel: () => {
      running.current?.abort()
      setState({ status: 'idle' })
    },
  }
}

export type MotionMatch = ReturnType<typeof useMotionMatch>
