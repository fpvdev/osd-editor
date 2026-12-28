import { createTask, decodeFrames, MAX_WAITING, MICROSECONDS } from './decode'
import type { EncoderFormat } from './encoder'
import type { SaveJob } from './output'
import { placePieces, type Piece, type PlacedPiece } from './pieces'
import { readData, type SoundSample } from './readVideo'
import { VideoWriter } from './writeVideo'

const KEY_FRAME_SECONDS = 2
const MAX_WRITES = 60

interface ExportOptions extends SaveJob {
  /** They follow each other in the saved video. */
  pieces: Piece[]
  format: EncoderFormat
}

/** Leaves what is between two ticks. Only a block of uncompressed sound can be divided. */
function cutSound(sample: SoundSample, from: number, to: number): SoundSample[] {
  const { offset, size, time, count } = sample

  if (count === 1) {
    return time >= from && time < to ? [sample] : []
  }

  const first = Math.max(0, Math.ceil(from - time))
  const kept = Math.min(count, Math.ceil(to - time)) - first
  const step = size / count

  return kept > 0
    ? [
        {
          ...sample,
          offset: offset + first * step,
          size: kept * step,
          time: time + first,
          duration: kept,
          count: kept,
        },
      ]
    : []
}

/** Copies the sound with the times of the saved video. */
async function* readSounds(pieces: PlacedPiece[]) {
  for (const { video, from, to, start } of pieces) {
    if (!video.audio) {
      continue
    }

    const { samples, timescale } = video.audio
    const needed = samples.flatMap((sample) => cutSound(sample, from * timescale, to * timescale))

    for await (const { sample, data } of readData(video.file, needed, 0)) {
      yield { data, time: sample.time / timescale - from + start, count: sample.count }
    }
  }
}

type Sound = { data: Uint8Array; time: number; count: number }

export async function exportVideo({ pieces, format, output, onProgress, signal }: ExportOptions) {
  const { placed, duration } = placePieces(pieces)
  const { video: track, audio } = pieces[0].video
  const { width, height } = format.config
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { alpha: false })!
  const task = createTask(signal)

  const writer = new VideoWriter(
    output,
    {
      width,
      height,
      timescale: track.timescale,
      sample: format.sample,
      settings: format.settings,
    },
    audio,
  )

  const sounds = readSounds(placed)
  let sound: Sound | null = null
  let writing = writer.start()
  let waitingWrites = 0
  let nextKeyFrame = 0

  /** Keeps the sound next to the frames that it belongs to. */
  const writeSoundUntil = async (time: number) => {
    for (;;) {
      sound ??= (await sounds.next()).value ?? null

      if (!sound || sound.time > time) {
        return
      }

      await writer.addAudio(sound.data, sound.time, sound.count)
      sound = null
    }
  }

  const write = (action: () => Promise<void>) => {
    waitingWrites++

    writing = writing
      .then(action)
      .catch(task.fail)
      .finally(() => waitingWrites--)
  }

  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      const settings = metadata?.decoderConfig?.description

      if (settings) {
        const bytes = ArrayBuffer.isView(settings)
          ? new Uint8Array(settings.buffer, settings.byteOffset, settings.byteLength)
          : new Uint8Array(settings)

        writer.setVideoSettings(bytes.slice())
      }

      const data = new Uint8Array(chunk.byteLength)
      const time = chunk.timestamp / MICROSECONDS

      chunk.copyTo(data)

      write(async () => {
        await writeSoundUntil(time)
        await writer.addVideo(data, time, chunk.type === 'key')
      })
    },
    error: task.fail,
  })

  /** The encoder and the disk can be slower than the decoder. */
  const waitForEncoder = async () => {
    await task.waitWhile(() => encoder.encodeQueueSize > MAX_WAITING)

    if (waitingWrites > MAX_WRITES) {
      await writing
    }

    task.check()
  }

  const savePiece = ({ video, composer, frameStep, from, to, start }: PlacedPiece) => {
    const first = Math.round(from * MICROSECONDS)
    const shift = Math.round(start * MICROSECONDS) - first
    let frameIndex = 0

    const encode = (frame: VideoFrame, videoTime: number) => {
      const isSkipped = frameIndex++ % frameStep !== 0

      if (isSkipped || task.hasFailed()) {
        return
      }

      const timestamp = frame.timestamp + shift
      const time = timestamp / MICROSECONDS
      const isKey = time >= nextKeyFrame

      composer.drawOver(context, frame, videoTime)

      const drawn = new VideoFrame(canvas, {
        timestamp,
        duration: (frame.duration ?? 0) * frameStep,
      })

      if (isKey) {
        nextKeyFrame = time + KEY_FRAME_SECONDS
      }

      encoder.encode(drawn, { keyFrame: isKey })
      drawn.close()
      onProgress(time / duration, canvas)
    }

    return decodeFrames({
      video,
      range: { from, to },
      onFrame: encode,
      onReady: waitForEncoder,
      signal,
    })
  }

  encoder.ondequeue = task.wake

  try {
    encoder.configure(format.config)

    for (const piece of placed) {
      await savePiece(piece)
    }

    await encoder.flush()
    await writing
    task.check()
    await writeSoundUntil(duration)
    await writer.finish(duration)
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close()
    }
  }
}
