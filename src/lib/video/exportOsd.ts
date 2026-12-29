import type { Rect, Size } from './frame'
import type { SaveJob } from './output'
import { framesBefore, momentsOf, placePieces, type Piece } from './pieces'
import { createFrameEncoder } from './prores/encodeFrame'
import { createSlicePool, THREADS } from './prores/slicePool'
import { VideoWriter } from './writeVideo'

/** How long the page can wait for the next frame. */
const BUDGET_MS = 30

/** Frames that are encoded at the same time. */
const MAX_WAITING = 3 * THREADS

/** Has whole numbers for the usual frame rates. */
const TIMESCALE = 60_000

interface WaitingFrame {
  /** Seconds of the saved video. */
  time: number
  /** Null when it looks like the previous one. */
  data: Promise<Uint8Array> | null
}

interface ExportOsdOptions extends SaveJob {
  /** They follow each other in the saved video. */
  pieces: Piece[]
  size: Size
  /** Null for the same moments as the frames of the video. */
  framerate: number | null
}

/** Lets the page react. Timers are slow in a hidden tab, but messages are not. */
function rest() {
  return new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()

    port1.onmessage = () => {
      port1.close()
      resolve()
    }

    port2.postMessage(null)
  })
}

/** Saves the OSD on a transparent background. */
export async function exportOsd(options: ExportOsdOptions) {
  const { pieces, size, framerate, output, onProgress, signal } = options
  const { placed, duration } = placePieces(pieces)
  const timescale = framerate === null ? pieces[0].video.video.timescale : TIMESCALE
  const canvas = new OffscreenCanvas(size.width, size.height)
  // Reading is slower without the graphics card, although the option promises the opposite.
  const context = canvas.getContext('2d', { willReadFrequently: false })!
  const pool = createSlicePool()
  const encoder = createFrameEncoder(size, pool.encodeSlices)
  const writer = new VideoWriter(output, { ...size, timescale, sample: 'ap4h' }, null)
  const waiting: WaitingFrame[] = []
  let restedAt = performance.now()

  const encodeArea = (area: Rect) => {
    const { left, top, width, height } = encoder.alignArea(area)
    const { data } = context.getImageData(left, top, width, height)

    return encoder.encode({ left, top, width, height, pixels: data })
  }

  /** Writes the frames that came first, until only so many wait. */
  const writeUntil = async (count: number) => {
    while (waiting.length > count) {
      const { time, data } = waiting.shift()!

      if (data) {
        await writer.addVideo(await data, time, true)
      } else {
        writer.repeatVideo(time)
      }

      if (performance.now() - restedAt > BUDGET_MS) {
        onProgress(time / duration, canvas)
        await rest()
        restedAt = performance.now()
      }

      signal.throwIfAborted()
    }
  }

  try {
    await writer.start()

    for (const piece of placed) {
      const { composer, from, start } = piece
      let isFirst = true

      for (const time of momentsOf(piece, framerate)) {
        const changed =
          composer.drawAlone(context, time) ?? (isFirst ? { left: 0, top: 0, ...size } : null)

        waiting.push({ time: start + time - from, data: changed && encodeArea(changed) })
        isFirst = false
        await writeUntil(MAX_WAITING)
      }
    }

    await writeUntil(0)
    // The last frame lasts as long as the others.
    await writer.finish(
      framerate === null ? duration : framesBefore(duration, framerate) / framerate,
    )
  } finally {
    pool.stop()
  }
}
