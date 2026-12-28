import { useState } from 'react'

import type { FlightLog } from '@/lib/log/flightLog'
import { readLog } from '@/lib/log/readLog'
import { ParamsError } from '@/lib/values'
import { VideoError } from '@/lib/video/boxes'
import { joinClips, type Clip } from '@/lib/video/clips'
import { readVideo } from '@/lib/video/readVideo'

export const VIDEO_FILES = '.mp4,.mov,.m4v'
export const LOG_FILES = '.bin,.bbl,.bfl,.txt,.log'

export interface OpenedLog {
  name: string
  flight: FlightLog
}

const isLog = ({ name }: File) => /\.(bin|bbl|bfl|txt|log)$/i.test(name)

function describe(cause: unknown) {
  return cause instanceof VideoError || cause instanceof ParamsError
    ? cause.message
    : 'The browser could not read this file.'
}

/** The video and the log that are open now. */
export function useVideoFiles() {
  const [clips, setClips] = useState<Clip[]>([])
  const [log, setLog] = useState<OpenedLog | null>(null)
  const [isOnlyLog, setIsOnlyLog] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isReading, setIsReading] = useState(false)

  /** The files can be dropped together. */
  const open = async (files: File[]) => {
    const logFile = files.find(isLog)
    const videos = files.filter((file) => !isLog(file))

    setError(null)
    setIsReading(true)

    try {
      if (videos.length > 0) {
        setClips(joinClips(await Promise.all(videos.map(readVideo))))
      }

      if (logFile) {
        setLog({ name: logFile.name, flight: readLog(await logFile.arrayBuffer()) })
      }
    } catch (cause) {
      setError(describe(cause))
    }

    setIsReading(false)
  }

  const close = () => {
    setClips([])
    setLog(null)
    setIsOnlyLog(false)
    setError(null)
  }

  return {
    clips,
    log,
    /** The user goes on without a video. */
    isOnlyLog,
    error,
    isReading,
    open,
    skipVideo: () => setIsOnlyLog(true),
    close,
  }
}

export type VideoFiles = ReturnType<typeof useVideoFiles>
