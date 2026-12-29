import { useState, type MouseEvent } from 'react'

import type { Clip } from '@/lib/video/clips'
import { NO_SHIFT } from '@/lib/video/recording'

import { useVideoClips } from '../hooks/useOpenedClips'
import type { OpenedLog } from '../hooks/useVideoFiles'
import { useVideoSync } from '../hooks/useVideoSync'

import { VideoWorkspace } from './VideoWorkspace'

/** Seconds from arming to the first frame, measured with DJI O4 and its goggles. */
const RECORDING_DELAY = 0.75

interface VideoEditorProps {
  clips: Clip[]
  log: OpenedLog
  onLeave: (event: MouseEvent, path: string) => void
}

/** Puts the OSD over a video. */
export function VideoEditor({ clips, log, onLeave }: VideoEditorProps) {
  const { flight } = log
  const [syncedTiming, setSyncedTiming] = useState(NO_SHIFT)
  const opened = useVideoClips(clips)
  const expectedStart = flight.armedFrom + RECORDING_DELAY

  const sync = useVideoSync(clips, flight, ({ recordingStart, drift }) =>
    setSyncedTiming({ shift: expectedStart - recordingStart, drift }),
  )

  return (
    <VideoWorkspace
      opened={opened}
      sync={sync}
      log={log}
      expectedStart={expectedStart}
      syncedTiming={syncedTiming}
      onLeave={onLeave}
    />
  )
}
