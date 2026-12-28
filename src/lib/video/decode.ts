import { VideoError } from './boxes'
import type { Range } from './pieces'
import { readData, type Sample, type Track, type Video, type VideoTrack } from './readVideo'

export const MICROSECONDS = 1e6

/** Frames of large videos take much memory, so few of them wait at a time. */
export const MAX_WAITING = 8

const toMicroseconds = (ticks: number, timescale: number) =>
  Math.round((ticks / timescale) * MICROSECONDS)

/** Frames are decoded from a key frame, which can be earlier than the first one that is needed. */
export function neededSamples({ samples, timescale }: Track, { from, to }: Range) {
  const start = Math.round(from * timescale)
  const end = Math.round(to * timescale)
  const first = samples.findLastIndex(({ time, isKey }) => isKey && time <= start)
  const last = samples.findLastIndex(({ time }) => time < end)

  return samples.slice(Math.max(0, first), last + 1)
}

export const toChunk = ({ time, duration, isKey }: Sample, timescale: number, data: Uint8Array) =>
  new EncodedVideoChunk({
    type: isKey ? 'key' : 'delta',
    timestamp: toMicroseconds(time, timescale),
    duration: toMicroseconds(duration, timescale),
    data,
  })

export async function configureDecoder(decoder: VideoDecoder, track: VideoTrack) {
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

/** Wakes up when a codec has taken a frame. */
export function createSignal() {
  let wake = () => {}

  return {
    wake: () => wake(),
    wait: () => new Promise<void>((resolve) => (wake = resolve)),
  }
}

interface DecodeOptions {
  video: Video
  range: Range
  /** The time is in seconds. The frame is closed after it. */
  onFrame: (frame: VideoFrame, time: number) => void
  signal: AbortSignal
}

/** Goes through the frames of a part of a video. */
export async function decodeFrames({ video, range, onFrame, signal }: DecodeOptions) {
  const { file, video: track } = video
  const progress = createSignal()
  let failure: unknown = null

  const fail = (cause: unknown) => {
    failure ??= cause
    progress.wake()
  }

  const check = () => {
    signal.throwIfAborted()

    if (failure) {
      throw failure
    }
  }

  const decoder = new VideoDecoder({
    output: (frame) => {
      const time = frame.timestamp / MICROSECONDS

      try {
        if (!failure && time >= range.from && time < range.to) {
          onFrame(frame, time)
        }
      } catch (cause) {
        fail(cause)
      } finally {
        frame.close()
      }
    },
    error: fail,
  })

  decoder.ondequeue = progress.wake

  try {
    await configureDecoder(decoder, track)

    for await (const { sample, data } of readData(file, neededSamples(track, range))) {
      while (decoder.decodeQueueSize > MAX_WAITING) {
        check()
        await progress.wait()
      }

      check()
      decoder.decode(toChunk(sample, track.timescale, data))
    }

    await decoder.flush()
    check()
  } finally {
    if (decoder.state !== 'closed') {
      decoder.close()
    }
  }
}
