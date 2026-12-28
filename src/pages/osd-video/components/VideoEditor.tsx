import { useState, type MouseEvent } from 'react'

import { withoutExtension } from '@/lib/fileName'
import type { Clip } from '@/lib/video/clips'

import { useChosenTime } from '../hooks/useChosenTime'
import { useMotionMatch } from '../hooks/useMotionMatch'
import { useOpenedLayout } from '../hooks/useOpenedLayout'
import { useVideoPlayback } from '../hooks/usePlayback'
import type { OpenedLog } from '../hooks/useVideoFiles'

import { VideoWorkspace } from './VideoWorkspace'

/** Seconds from arming to the first frame, measured with DJI O4 and its goggles. */
const RECORDING_DELAY = 0.75

const ALL = 'all'

interface VideoEditorProps {
  clips: Clip[]
  log: OpenedLog
  onLeave: (event: MouseEvent, path: string) => void
}

/** Puts the OSD over a video. Keeps what does not depend on the layout. */
export function VideoEditor({ clips, log, onLeave }: VideoEditorProps) {
  const { flight } = log
  const layout = useOpenedLayout(log)
  const [name, setName] = useState(() => withoutExtension(clips[0].video.file.name))
  const { playback, player, clip, isAll, openAll, openClip } = useVideoPlayback(clips)
  const shownClips = isAll ? clips : [clip]
  const chosenTime = useChosenTime(shownClips, playback)
  const expectedStart = flight.armedFrom + RECORDING_DELAY

  const match = useMotionMatch(clips, flight, ({ recordingStart, drift }) =>
    layout.setTiming({ shift: expectedStart - recordingStart, drift }),
  )

  const parts = {
    label: 'Part of the recording',
    options: [{ id: ALL, label: 'All parts' }, ...clips.map(({ label }) => ({ id: label, label }))],
    value: isAll ? ALL : clip.label,
    onChange: (id: string) =>
      id === ALL ? openAll() : openClip(clips.findIndex(({ label }) => label === id)),
  }

  return (
    <VideoWorkspace
      key={layout.id}
      name={name}
      clips={clips}
      clip={clip}
      shownClips={shownClips}
      parts={clips.length > 1 ? parts : null}
      playback={playback}
      chosenTime={chosenTime}
      video={{ player, match }}
      flight={flight}
      expectedStart={expectedStart}
      layout={layout}
      logName={log.name}
      onRename={setName}
      onLeave={onLeave}
    />
  )
}
