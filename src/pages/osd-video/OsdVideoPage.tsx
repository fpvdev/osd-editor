import type { MouseEvent } from 'react'

import { SECTIONS } from '@/lib/sections'

import { LeaveAlert } from './components/LeaveAlert'
import { LogEditor } from './components/LogEditor'
import { RecordedVideoEditor, RecordingEditor } from './components/RecordingEditor'
import { VideoEditor } from './components/VideoEditor'
import { VideoStart } from './components/VideoStart'
import { useLeaveGuard } from './hooks/useLeaveGuard'
import { useVideoFiles, type VideoFiles } from './hooks/useVideoFiles'

interface OpenedFilesProps {
  files: VideoFiles
  onLeave: (event: MouseEvent, path: string) => void
}

function OpenedFiles({ files, onLeave }: OpenedFilesProps) {
  const { clips, osd, isWithoutVideo } = files
  const hasVideo = clips.length > 0

  if (!osd || (!hasVideo && !isWithoutVideo)) {
    return <VideoStart section={SECTIONS.video} files={files} />
  }

  if (osd.kind === 'log') {
    return hasVideo ? (
      <VideoEditor clips={clips} log={osd.log} onLeave={onLeave} />
    ) : (
      <LogEditor log={osd.log} onLeave={onLeave} />
    )
  }

  return hasVideo ? (
    <RecordedVideoEditor clips={clips} recordings={osd.recordings} onLeave={onLeave} />
  ) : (
    <RecordingEditor recordings={osd.recordings} onLeave={onLeave} />
  )
}

export function OsdVideoPage() {
  const files = useVideoFiles()
  const isEditorOpen = files.osd !== null && (files.clips.length > 0 || files.isWithoutVideo)
  const guard = useLeaveGuard(isEditorOpen, files.close)

  return (
    <div className="min-h-svh">
      <OpenedFiles files={files} onLeave={guard.ask} />
      <LeaveAlert isOpen={guard.isAsking} onStay={guard.stay} onLeave={guard.leave} />
    </div>
  )
}
