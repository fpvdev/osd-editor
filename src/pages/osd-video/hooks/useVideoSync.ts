import { useEffect, useEffectEvent, useRef, useState } from 'react'

import type { FlightLog } from '@/lib/log/flightLog'
import { VideoError } from '@/lib/video/boxes'
import type { Clip } from '@/lib/video/clips'
import { logRate, recordingStartOf } from '@/lib/video/recording'
import { syncVideo, type SyncSource } from '@/lib/video/sync/syncVideo'

interface FoundRecording {
  /** The time of the log when the first clip begins. */
  recordingStart: number
  /** By which part the clock of the log is faster than expected. */
  drift: number
  source: SyncSource
}

export type SyncState =
  | { status: 'idle' }
  | ({ status: 'found' } & FoundRecording)
  | { status: 'comparing'; progress: number }
  | { status: 'failed'; reason: string }

type OnFound = (found: FoundRecording) => void

const NOT_FOUND = 'No clear match. It needs a clean video with turns.'

async function syncClips(
  clips: Clip[],
  flight: FlightLog,
  onProgress: (progress: number) => void,
  signal: AbortSignal,
) {
  for (const [i, clip] of clips.entries()) {
    const found = await syncVideo({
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
export function useVideoSync(clips: Clip[], flight: FlightLog, onFirstFound: OnFound) {
  const [state, setState] = useState<SyncState>({ status: 'comparing', progress: 0 })
  const [lastFound, setLastFound] = useState<FoundRecording | null>(null)
  const running = useRef<AbortController | null>(null)

  const run = async (ordered: Clip[], onFound: OnFound) => {
    const controller = new AbortController()
    const { signal } = controller

    const show = (next: SyncState) => {
      if (!signal.aborted) {
        setState(next)
      }
    }

    running.current?.abort()
    running.current = controller

    try {
      const found = await syncClips(
        ordered,
        flight,
        (progress) => show({ status: 'comparing', progress }),
        signal,
      )

      signal.throwIfAborted()

      if (found === null) {
        show({ status: 'failed', reason: NOT_FOUND })
      } else {
        show({ status: 'found', ...found })
        setLastFound(found)
        onFound(found)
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
    /** Stays while another search runs, and also when that one finds nothing. */
    lastFound,
    /** Begins with the clip that is open. */
    start: (clip: Clip, onFound: OnFound) => {
      setState({ status: 'comparing', progress: 0 })
      void run([clip, ...clips.filter((other) => other !== clip)], onFound)
    },
    cancel: () => {
      running.current?.abort()
      setState(lastFound ? { status: 'found', ...lastFound } : { status: 'idle' })
    },
  }
}

export type VideoSync = ReturnType<typeof useVideoSync>
