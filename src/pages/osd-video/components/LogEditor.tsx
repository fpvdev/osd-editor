import { useMemo, useState, type MouseEvent } from 'react'

import { withoutExtension } from '@/lib/fileName'
import { createLogClips } from '@/lib/video/logClips'

import { useChosenTime } from '../hooks/useChosenTime'
import { useOpenedLayout } from '../hooks/useOpenedLayout'
import { useLogPlayback } from '../hooks/usePlayback'
import type { OpenedLog } from '../hooks/useVideoFiles'

import { VideoWorkspace } from './VideoWorkspace'

interface LogEditorProps {
  log: OpenedLog
  onLeave: (event: MouseEvent, path: string) => void
}

/** Shows the OSD of a log without a video. */
export function LogEditor({ log, onLeave }: LogEditorProps) {
  const { flight } = log
  const layout = useOpenedLayout(log)
  const clips = useMemo(() => createLogClips(log.name, flight), [log.name, flight])
  const [name, setName] = useState(() => withoutExtension(log.name))
  const longest = flight.flights.findIndex(({ armed }) => armed === flight.armedFrom)
  const [clip, setClip] = useState(clips.at(longest)!)
  const playback = useLogPlayback(clip.video.duration)
  const chosenTime = useChosenTime([clip], playback)

  const parts = {
    label: 'Part of the log',
    options: clips.map(({ label }) => ({ id: label, label })),
    value: clip.label,
    onChange: (id: string) => {
      setClip(clips.find(({ label }) => label === id)!)
      playback.seek(0)
    },
  }

  return (
    <VideoWorkspace
      key={layout.id}
      name={name}
      clips={[clip]}
      clip={clip}
      shownClips={[clip]}
      parts={parts}
      playback={playback}
      chosenTime={chosenTime}
      video={null}
      flight={flight}
      expectedStart={flight.start}
      layout={layout}
      logName={log.name}
      onRename={setName}
      onLeave={onLeave}
    />
  )
}
