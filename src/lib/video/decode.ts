import { VideoError } from './boxes'
import type { Range } from './pieces'
import { readData, type Sample, type Track, type Video, type VideoTrack } from './readVideo'

export const MICROSECONDS = 1e6

/** Frames of large videos take much memory, so few of them wait at a time. */
export const MAX_WAITING = 8

const toMicroseconds = (ticks: number, timescale: number) =>
  Math.round((ticks / timescale) * MICROSECONDS)

/** Frames are decoded from a key frame, which can be earlier than the first one that is needed. */
function neededSamples({ samples, timescale }: Track, { from, to }: Range) {
  const start = Math.round(from * timescale)
  const end = Math.round(to * timescale)
  const first = samples.findLastIndex(({ time, isKey }) => isKey && time <= start)
  const last = samples.findLastIndex(({ time }) => time < end)

  return samples.slice(Math.max(0, first), last + 1)
}

const toChunk = ({ time, duration, isKey }: Sample, timescale: number, data: Uint8Array) =>
  new EncodedVideoChunk({
    type: isKey ? 'key' : 'delta',
    timestamp: toMicroseconds(time, timescale),
    duration: toMicroseconds(duration, timescale),
    data,
  })

async function configureDecoder(decoder: VideoDecoder, track: VideoTrack) {
  const config = {
    codec: track.codec,
    codedWidth: track.width,
    codedHeight: track.height,
    description: track.description,
  }

  const { supported } = await VideoDecoder.isConfigSupported(config)

  if (!supported) {
    throw new VideoError('This browser cannot read the frames of this video.')
  }

  decoder.configure(config)
}

/** Connects the callbacks of a codec with the loop that feeds it. */
export function createTask(signal: AbortSignal) {
  let failure: unknown = null
  let resume = () => {}

  /** The loop looks again whether it can go on. */
  const wake = () => resume()

  const check = () => {
    signal.throwIfAborted()

    if (failure) {
      throw failure
    }
  }

  signal.addEventListener('abort', wake, { once: true })

  return {
    wake,
    fail: (cause: unknown) => {
      failure ??= cause
      wake()
    },
    hasFailed: () => failure !== null,
    /** Throws when the user has canceled or a callback has failed. */
    check,
    waitWhile: async (isBusy: () => boolean) => {
      while (isBusy()) {
        check()
        await new Promise<void>((resolve) => (resume = resolve))
      }
    },
  }
}

interface DecodeOptions {
  video: Video
  range: Range
  /** The time is in seconds. The frame is closed after it. */
  onFrame: (frame: VideoFrame, time: number) => void
  /** Waits until more frames can be taken. */
  onReady?: () => Promise<void>
  signal: AbortSignal
}

/** Goes through the frames of a part of a video. */
export async function decodeFrames(options: DecodeOptions) {
  const { video, range, onFrame, onReady, signal } = options
  const { file, video: track } = video
  const task = createTask(signal)
  // The times of the frames are whole microseconds.
  const first = Math.round(range.from * MICROSECONDS)
  const end = range.to * MICROSECONDS - 1

  const decoder = new VideoDecoder({
    output: (frame) => {
      try {
        if (!task.hasFailed() && frame.timestamp >= first && frame.timestamp < end) {
          onFrame(frame, frame.timestamp / MICROSECONDS)
        }
      } catch (cause) {
        task.fail(cause)
      } finally {
        frame.close()
      }
    },
    error: task.fail,
  })

  decoder.ondequeue = task.wake

  try {
    await configureDecoder(decoder, track)

    for await (const { sample, data } of readData(file, neededSamples(track, range))) {
      await task.waitWhile(() => decoder.decodeQueueSize > MAX_WAITING)
      await onReady?.()
      task.check()
      decoder.decode(toChunk(sample, track.timescale, data))
    }

    await decoder.flush()
    task.check()
  } finally {
    if (decoder.state !== 'closed') {
      decoder.close()
    }
  }
}
