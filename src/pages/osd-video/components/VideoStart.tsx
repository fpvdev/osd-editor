import { CircleAlertIcon } from 'lucide-react'

import { FileDrop } from '@/components/FileDrop'
import { StartHeader } from '@/components/StartHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { Section } from '@/lib/sections'
import { formatTime } from '@/lib/time'
import type { Clip } from '@/lib/video/clips'

import { LOG_FILES, VIDEO_FILES, type VideoFiles } from '../hooks/useVideoFiles'

const LOG_HINT = 'BIN of ArduPilot, or blackbox of INAV or Betaflight'
const VIDEO_HINT = 'MP4 or MOV, all parts at once'

function describeClips(clips: Clip[]) {
  const duration = formatTime(clips.reduce((sum, { video }) => sum + video.duration, 0))

  return clips.length > 1 ? `${clips.length} parts, ${duration}` : duration
}

interface VideoStartProps {
  section: Section
  files: VideoFiles
}

/** Asks for the log and the video. The editor opens when both are there. */
export function VideoStart({ section, files }: VideoStartProps) {
  const { clips, log, error, isReading } = files

  const drop = {
    disabled: isReading,
    className: 'min-h-44 min-w-0 px-4 text-center',
    onFiles: (chosen: File[]) => void files.open(chosen),
  }

  return (
    <>
      <StartHeader section={section} />
      <main className="mx-auto max-w-2xl space-y-8 px-4 py-12 sm:px-6 sm:py-20">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">Put the OSD over your video</h1>
          <p className="text-pretty text-muted-foreground">
            Choose the log and the video of the same flight, or drop them anywhere on the page. The
            files stay on your computer.
          </p>
        </div>
        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>Could not open the file</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <FileDrop
            {...drop}
            accept={LOG_FILES}
            chosen={log?.name}
            hint={log ? formatTime(log.flight.end - log.flight.start) : LOG_HINT}
          >
            Flight log
          </FileDrop>
          <FileDrop
            {...drop}
            accept={VIDEO_FILES}
            multiple
            chosen={clips[0]?.video.file.name}
            hint={clips.length > 0 ? describeClips(clips) : VIDEO_HINT}
          >
            Video of the air unit
          </FileDrop>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-6">
          <div className="space-y-0.5">
            <h2 className="font-medium">No video?</h2>
            <p className="text-sm text-pretty text-muted-foreground">
              Save only the OSD with a transparent background from the log.
            </p>
          </div>
          <Button
            variant={log ? 'default' : 'outline'}
            disabled={!log || isReading}
            onClick={files.skipVideo}
          >
            Continue without a video
          </Button>
        </div>
      </main>
    </>
  )
}
