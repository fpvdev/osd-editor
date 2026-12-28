import type { MouseEvent } from 'react'

import { SECTIONS } from '@/lib/sections'

import { LeaveAlert } from './components/LeaveAlert'
import { LogEditor } from './components/LogEditor'
import { VideoEditor } from './components/VideoEditor'
import { VideoStart } from './components/VideoStart'
import { useLeaveGuard } from './hooks/useLeaveGuard'
import { useVideoFiles, type VideoFiles } from './hooks/useVideoFiles'

interface OpenedFilesProps {
  files: VideoFiles
  onLeave: (event: MouseEvent, path: string) => void
}

function OpenedFiles({ files, onLeave }: OpenedFilesProps) {
  const { clips, log, isOnlyLog } = files

  if (log && clips.length > 0) {
    return <VideoEditor clips={clips} log={log} onLeave={onLeave} />
  }

  if (log && isOnlyLog) {
    return <LogEditor log={log} onLeave={onLeave} />
  }

  return <VideoStart section={SECTIONS.video} files={files} />
}

export function OsdVideoPage() {
  const files = useVideoFiles()
  const isEditorOpen = files.log !== null && (files.clips.length > 0 || files.isOnlyLog)
  const guard = useLeaveGuard(isEditorOpen, files.close)

  return (
    <div className="min-h-svh">
      <OpenedFiles files={files} onLeave={guard.ask} />
      <LeaveAlert isOpen={guard.isAsking} onStay={guard.stay} onLeave={guard.leave} />
    </div>
  )
}
