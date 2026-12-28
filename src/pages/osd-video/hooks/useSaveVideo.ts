import { useEffect, useRef, useState } from 'react'

import { VideoError } from '@/lib/video/boxes'
import { choosePlace, type SaveJob, type VideoExtension } from '@/lib/video/output'

type Status = 'idle' | 'saving' | 'done'

export interface SavedFile {
  name: string
  /** Seconds. */
  duration: number
  write: (job: SaveJob) => Promise<void>
}

const PROGRESS_STEP = 0.001
const PREVIEW_MS = 500

const isCanceled = (cause: unknown) => cause instanceof DOMException && cause.name === 'AbortError'

function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function useSaveVideo() {
  const [status, setStatus] = useState<Status>('idle')
  const [progress, setProgress] = useState(0)
  /** Milliseconds. */
  const [timeLeft, setTimeLeft] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const canceling = useRef<AbortController | null>(null)

  useEffect(() => () => canceling.current?.abort(), [])

  const save = async (files: SavedFile[], extension: VideoExtension) => {
    setError(null)

    const names = files.map(({ name }) => name)

    const createFile = await choosePlace(names, extension).catch((cause: unknown) => {
      if (!isCanceled(cause)) {
        setError('The browser cannot write to this place.')
      }

      return null
    })

    if (!createFile) {
      return
    }

    const controller = new AbortController()
    const startedAt = performance.now()
    const total = files.reduce((sum, { duration }) => sum + duration, 0)
    let saved = 0
    let shown = 0
    let previewedAt = -Infinity

    const showProgress = (part: number) => {
      if (part - shown < PROGRESS_STEP) {
        return
      }

      shown = part
      setProgress(part)
      setTimeLeft(((performance.now() - startedAt) / part) * (1 - part))
    }

    const showFrame = (frame: OffscreenCanvas) => {
      const context = preview.current?.getContext('2d')

      if (!context || performance.now() - previewedAt < PREVIEW_MS) {
        return
      }

      const { width, height } = context.canvas

      previewedAt = performance.now()
      context.clearRect(0, 0, width, height)
      context.drawImage(frame, 0, 0, width, height)
    }

    const saveFile = async ({ name, duration, write }: SavedFile) => {
      const file = await createFile(name)

      try {
        await write({
          output: file,
          signal: controller.signal,
          onProgress: (part, frame) => {
            showProgress((saved + part * duration) / total)
            showFrame(frame)
          },
        })
      } catch (cause) {
        await file.discard().catch(() => {})
        throw cause
      }

      const blob = await file.close()

      if (blob) {
        saveBlob(blob, `${name}.${extension}`)
      }

      saved += duration
    }

    canceling.current = controller
    setProgress(0)
    setTimeLeft(null)
    setStatus('saving')

    try {
      for (const file of files) {
        await saveFile(file)
      }

      setStatus('done')
    } catch (cause) {
      setStatus('idle')

      if (!isCanceled(cause)) {
        setError(
          cause instanceof VideoError ? cause.message : 'The browser could not save this video.',
        )
      }
    }
  }

  return {
    status,
    progress,
    timeLeft,
    error,
    preview,
    save,
    cancel: () => canceling.current?.abort(),
    reset: () => setStatus('idle'),
  }
}
