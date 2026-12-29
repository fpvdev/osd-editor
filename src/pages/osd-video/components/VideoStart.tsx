import { CircleAlertIcon, TriangleAlertIcon } from 'lucide-react'

import { FileDrop } from '@/components/FileDrop'
import { StartHeader } from '@/components/StartHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { Section } from '@/lib/sections'
import { formatTime } from '@/lib/time'
import type { Clip } from '@/lib/video/clips'
import { canWriteToDisk } from '@/lib/video/output'

import { OSD_FILES, VIDEO_FILES, type OpenedOsd, type VideoFiles } from '../hooks/useVideoFiles'

const OSD_HINT = 'ArduPilot BIN, INAV or Betaflight blackbox, or .osd of the goggles'
const VIDEO_HINT = 'MP4 or MOV, all parts at once'

const describeParts = (count: number, seconds: number) =>
  count > 1 ? `${count} parts, ${formatTime(seconds)}` : formatTime(seconds)

/** The name of the first file, and how long all of them are. */
function describeOsd(osd: OpenedOsd) {
  if (osd.kind === 'log') {
    const { name, flight } = osd.log

    return { name, hint: formatTime(flight.end - flight.start) }
  }

  const { recordings } = osd
  const seconds = recordings.reduce((sum, { recording }) => sum + recording.times.at(-1)!, 0)

  return { name: recordings[0].name, hint: describeParts(recordings.length, seconds) }
}

function describeClips(clips: Clip[]) {
  return describeParts(
    clips.length,
    clips.reduce((sum, { video }) => sum + video.duration, 0),
  )
}

interface VideoStartProps {
  section: Section
  files: VideoFiles
}

/** Asks for the OSD and the video. The editor opens when both are there. */
export function VideoStart({ section, files }: VideoStartProps) {
  const { clips, osd, error, isReading } = files
  const openedOsd = osd && describeOsd(osd)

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
            Choose the video and the flight log, or the .osd file that the goggles saved next to the
            video. You can also drop them anywhere on the page. The files stay on your computer.
          </p>
        </div>
        {!canWriteToDisk() && (
          <Alert className="border-amber-400/30">
            <TriangleAlertIcon className="text-amber-400!" />
            <AlertTitle>Use Chrome or Edge on a computer</AlertTitle>
            <AlertDescription>
              In this browser saving can be very slow, and long videos may not be saved at all.
            </AlertDescription>
          </Alert>
        )}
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
            accept={OSD_FILES}
            multiple
            chosen={openedOsd?.name}
            hint={openedOsd?.hint ?? OSD_HINT}
          >
            Flight log or OSD file
          </FileDrop>
          <FileDrop
            {...drop}
            accept={VIDEO_FILES}
            multiple
            chosen={clips[0]?.video.file.name}
            hint={clips.length > 0 ? describeClips(clips) : VIDEO_HINT}
          >
            Video without the OSD
          </FileDrop>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t pt-6">
          <div className="space-y-0.5">
            <h2 className="font-medium">No video?</h2>
            <p className="text-sm text-pretty text-muted-foreground">
              Save only the OSD with a transparent background.
            </p>
          </div>
          <Button
            variant={osd ? 'default' : 'outline'}
            disabled={!osd || isReading}
            onClick={files.skipVideo}
          >
            Continue without a video
          </Button>
        </div>
      </main>
    </>
  )
}
