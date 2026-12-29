import { useMemo, type MouseEvent } from 'react'

import { createLogClips } from '@/lib/video/logClips'
import { NO_SHIFT } from '@/lib/video/recording'

import { useEmptyClips } from '../hooks/useOpenedClips'
import type { OpenedLog } from '../hooks/useVideoFiles'

import { VideoWorkspace } from './VideoWorkspace'

interface LogEditorProps {
  log: OpenedLog
  onLeave: (event: MouseEvent, path: string) => void
}

/** Shows the OSD of a log without a video. */
export function LogEditor({ log, onLeave }: LogEditorProps) {
  const { flight } = log
  const clips = useMemo(() => createLogClips(log.name, flight), [log.name, flight])
  const longest = flight.flights.findIndex(({ armed }) => armed === flight.armedFrom)
  const opened = useEmptyClips(clips, clips.at(longest)!, 'Part of the log')

  return (
    <VideoWorkspace
      opened={opened}
      match={null}
      log={log}
      expectedStart={flight.start}
      matchedTiming={NO_SHIFT}
      onLeave={onLeave}
    />
  )
}
