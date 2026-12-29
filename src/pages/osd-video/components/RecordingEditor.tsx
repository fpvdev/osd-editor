import { useMemo, type MouseEvent } from 'react'

import { withoutExtension } from '@/lib/fileName'
import type { OpenedRecording } from '@/lib/recordedOsd/placeRecordings'
import { formatTime } from '@/lib/time'
import type { Clip } from '@/lib/video/clips'
import { createEmptyVideo } from '@/lib/video/emptyVideo'

import { useEmptyClips, useVideoClips } from '../hooks/useOpenedClips'

import { RecordingWorkspace } from './RecordingWorkspace'

interface RecordingEditorProps {
  recordings: OpenedRecording[]
  onLeave: (event: MouseEvent, path: string) => void
}

/** Puts the OSD that the goggles recorded over their video. */
export function RecordedVideoEditor({ clips, ...props }: RecordingEditorProps & { clips: Clip[] }) {
  return <RecordingWorkspace opened={useVideoClips(clips)} {...props} />
}

/** Shows the OSD that the goggles recorded without the video. */
export function RecordingEditor(props: RecordingEditorProps) {
  const { recordings } = props

  const clips = useMemo(
    () =>
      recordings.map(({ name, recording }): Clip => {
        const seconds = recording.times.at(-1)!

        return {
          video: createEmptyVideo(name, seconds),
          label: `${withoutExtension(name)}, ${formatTime(seconds)}`,
          start: 0,
          rate: 1,
        }
      }),
    [recordings],
  )

  return (
    <RecordingWorkspace
      opened={useEmptyClips(clips, clips[0], 'Part of the recording')}
      {...props}
    />
  )
}
