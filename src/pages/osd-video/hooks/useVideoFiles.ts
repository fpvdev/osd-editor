import { useState } from 'react'

import { compareNames } from '@/lib/fileName'
import type { FlightLog } from '@/lib/log/flightLog'
import { readLog } from '@/lib/log/readLog'
import type { OpenedRecording } from '@/lib/recordedOsd/placeRecordings'
import { readRecording } from '@/lib/recordedOsd/readRecording'
import { ParamsError } from '@/lib/values'
import { VideoError } from '@/lib/video/boxes'
import { joinClips, type Clip } from '@/lib/video/clips'
import { readVideo } from '@/lib/video/readVideo'

export const VIDEO_FILES = '.mp4,.mov,.m4v'
export const OSD_FILES = '.bin,.bbl,.bfl,.txt,.log,.osd'

export interface OpenedLog {
  name: string
  flight: FlightLog
}

/** Where the OSD comes from: it is drawn from a log, or the goggles recorded it. */
export type OpenedOsd =
  { kind: 'log'; log: OpenedLog } | { kind: 'recordings'; recordings: OpenedRecording[] }

const isVideo = ({ name }: File) => /\.(mp4|mov|m4v)$/i.test(name)
const isRecording = ({ name }: File) => /\.osd$/i.test(name)
const isLog = ({ name }: File) => /\.(bin|bbl|bfl|txt|log)$/i.test(name)

function describe(cause: unknown) {
  return cause instanceof VideoError || cause instanceof ParamsError
    ? cause.message
    : 'The browser could not read this file.'
}

/** Reads the files of the OSD. Null when there are none. */
async function readOsd(files: File[]): Promise<OpenedOsd | null> {
  const recorded = files.filter(isRecording)
  const logFile = files.find(isLog)

  if (recorded.length > 0) {
    const recordings = await Promise.all(
      recorded.map(async (file) => ({
        name: file.name,
        recording: readRecording(await file.arrayBuffer()),
      })),
    )

    return {
      kind: 'recordings',
      recordings: recordings.toSorted((a, b) => compareNames(a.name, b.name)),
    }
  }

  if (!logFile) {
    return null
  }

  const flight = readLog(await logFile.arrayBuffer())

  return { kind: 'log', log: { name: logFile.name, flight } }
}

/** The video and the OSD that are open now. */
export function useVideoFiles() {
  const [clips, setClips] = useState<Clip[]>([])
  const [osd, setOsd] = useState<OpenedOsd | null>(null)
  const [isWithoutVideo, setIsWithoutVideo] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isReading, setIsReading] = useState(false)

  /** The files can be dropped together with others, such as subtitles, which are left out. */
  const open = async (files: File[]) => {
    const videos = files.filter(isVideo)

    setError(null)
    setIsReading(true)

    try {
      if (videos.length > 0) {
        setClips(joinClips(await Promise.all(videos.map(readVideo))))
      }

      const nextOsd = await readOsd(files)

      if (nextOsd) {
        setOsd(nextOsd)
      } else if (files.length > 0 && videos.length === 0) {
        setError('Choose an MP4 or MOV video, a flight log or an .osd file.')
      }
    } catch (cause) {
      setError(describe(cause))
    }

    setIsReading(false)
  }

  const close = () => {
    setClips([])
    setOsd(null)
    setIsWithoutVideo(false)
    setError(null)
  }

  return {
    clips,
    osd,
    /** The user goes on without a video. */
    isWithoutVideo,
    error,
    isReading,
    open,
    skipVideo: () => setIsWithoutVideo(true),
    close,
  }
}

export type VideoFiles = ReturnType<typeof useVideoFiles>
