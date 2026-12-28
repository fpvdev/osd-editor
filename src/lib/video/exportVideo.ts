import {
  configureDecoder,
  createSignal,
  MAX_WAITING,
  MICROSECONDS,
  neededSamples,
  toChunk,
} from './decode'
import type { EncoderFormat } from './encoder'
import { alignPiece, type Piece } from './pieces'
import { readData } from './readVideo'
import { VideoWriter, type Output } from './writeVideo'

const KEY_FRAME_SECONDS = 2
const MAX_WRITES = 60

interface ExportOptions {
  /** They follow each other in the saved video. */
  pieces: Piece[]
  format: EncoderFormat
  output: Output
  /** Gets a part from 0 to 1 and the last frame. */
  onProgress: (part: number, frame: OffscreenCanvas) => void
  signal: AbortSignal
}

/** A piece and the second of the saved video where it begins. */
type PlacedPiece = Piece & { start: number }

function placePieces(pieces: Piece[]) {
  const placed: PlacedPiece[] = []
  let start = 0

  for (const piece of pieces.map(alignPiece)) {
    placed.push({ ...piece, start })
    start += piece.to - piece.from
  }

  return { placed, duration: start }
}

/** Copies the sound with the times of the saved video. */
async function* readSounds(pieces: PlacedPiece[]) {
  for (const { video, from, to, start } of pieces) {
    if (!video.audio) {
      continue
    }

    const { samples, timescale } = video.audio

    const needed = samples.filter(({ time }) => time >= from * timescale && time < to * timescale)

    for await (const { sample, data } of readData(video.file, needed, 0)) {
      yield { data, time: sample.time / timescale - from + start }
    }
  }
}

type Sound = { data: Uint8Array; time: number }

export async function exportVideo({ pieces, format, output, onProgress, signal }: ExportOptions) {
  const { placed, duration } = placePieces(pieces)
  const { video: track, audio } = pieces[0].video
  const { width, height } = format.config
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext('2d', { alpha: false })!
  const progress = createSignal()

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
  let current = placed[0]
  /** Counts the frames of the current piece. */
  let frameIndex = 0
  let failure: unknown = null
  let writing = writer.start()
  let waitingWrites = 0
  let nextKeyFrame = 0

  const fail = (cause: unknown) => {
    failure ??= cause
    progress.wake()
  }

  /** Keeps the sound next to the frames that it belongs to. */
  const writeSoundUntil = async (time: number) => {
    for (;;) {
      sound ??= (await sounds.next()).value ?? null

      if (!sound || sound.time > time) {
        return
      }

      await writer.addAudio(sound.data, sound.time)
      sound = null
    }
  }

  const write = (action: () => Promise<void>) => {
    waitingWrites++

    writing = writing
      .then(action)
      .catch(fail)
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
    error: fail,
  })

  const encode = (frame: VideoFrame) => {
    const { composer, frameStep, from, to, start } = current
    const first = Math.round(from * MICROSECONDS)

    if (failure || frame.timestamp < first || frame.timestamp >= to * MICROSECONDS - 1) {
      return
    }

    const isSkipped = frameIndex % frameStep !== 0

    frameIndex++

    if (isSkipped) {
      return
    }

    const timestamp = frame.timestamp - first + Math.round(start * MICROSECONDS)
    const time = timestamp / MICROSECONDS
    const isKey = time >= nextKeyFrame

    composer.drawOver(context, frame, frame.timestamp / MICROSECONDS)

    const drawn = new VideoFrame(canvas, { timestamp, duration: (frame.duration ?? 0) * frameStep })

    if (isKey) {
      nextKeyFrame = time + KEY_FRAME_SECONDS
    }

    encoder.encode(drawn, { keyFrame: isKey })
    drawn.close()
    onProgress(time / duration, canvas)
  }

  const decoder = new VideoDecoder({
    output: (frame) => {
      try {
        encode(frame)
      } catch (cause) {
        fail(cause)
      } finally {
        frame.close()
      }
    },
    error: fail,
  })

  const check = () => {
    signal.throwIfAborted()

    if (failure) {
      throw failure
    }
  }

  const decode = async (piece: PlacedPiece) => {
    const { file, video } = piece.video

    current = piece
    frameIndex = 0
    await configureDecoder(decoder, video)

    for await (const { sample, data } of readData(file, neededSamples(video, piece))) {
      while (decoder.decodeQueueSize > MAX_WAITING || encoder.encodeQueueSize > MAX_WAITING) {
        check()
        await progress.wait()
      }

      if (waitingWrites > MAX_WRITES) {
        await writing
      }

      check()

      decoder.decode(toChunk(sample, video.timescale, data))
    }

    await decoder.flush()
  }

  encoder.ondequeue = progress.wake
  decoder.ondequeue = progress.wake
  signal.addEventListener('abort', progress.wake)

  try {
    encoder.configure(format.config)

    for (const piece of placed) {
      await decode(piece)
    }

    await encoder.flush()
    await writing
    check()
    await writeSoundUntil(duration)
    await writer.finish(duration)
  } finally {
    signal.removeEventListener('abort', progress.wake)

    for (const codec of [decoder, encoder]) {
      if (codec.state !== 'closed') {
        codec.close()
      }
    }
  }
}
