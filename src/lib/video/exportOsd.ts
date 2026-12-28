import type { Size } from './frame'
import type { SaveJob } from './output'
import { framesBefore, momentsOf, placePieces, type Piece } from './pieces'
import { createFrameEncoder } from './prores/encodeFrame'
import { VideoWriter } from './writeVideo'

/** How long the page can wait for the next frame. */
const BUDGET_MS = 30

/** Has whole numbers for the usual frame rates. */
const TIMESCALE = 60_000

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
  const encoder = createFrameEncoder(size)
  const writer = new VideoWriter(output, { ...size, timescale, sample: 'ap4h' }, null)
  let restedAt = performance.now()

  await writer.start()

  for (const piece of placed) {
    const { composer, from, start } = piece
    let isFirst = true

    for (const time of momentsOf(piece, framerate)) {
      const writtenTime = start + time - from

      const changed =
        composer.drawAlone(context, time) ?? (isFirst ? { left: 0, top: 0, ...size } : null)

      if (changed) {
        const area = encoder.alignArea(changed)
        const { data } = context.getImageData(area.left, area.top, area.width, area.height)

        await writer.addVideo(encoder.encode({ ...area, pixels: data }), writtenTime, true)
        isFirst = false
      } else {
        writer.repeatVideo(writtenTime)
      }

      if (performance.now() - restedAt > BUDGET_MS) {
        onProgress(writtenTime / duration, canvas)
        await rest()
        restedAt = performance.now()
      }

      signal.throwIfAborted()
    }
  }

  // The last frame lasts as long as the others.
  await writer.finish(framerate === null ? duration : framesBefore(duration, framerate) / framerate)
}
