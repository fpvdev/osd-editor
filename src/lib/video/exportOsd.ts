import type { Size } from './frame'
import { alignPiece, framesIn, type Piece } from './pieces'
import { createFrameEncoder } from './prores/encodeFrame'
import { VideoWriter, type Output } from './writeVideo'

/** How long the page can wait for the next frame. */
const BUDGET_MS = 30

interface ExportOsdOptions {
  /** They follow each other in the saved video. */
  pieces: Piece[]
  size: Size
  output: Output
  /** Gets a part from 0 to 1 and the last frame. */
  onProgress: (part: number, frame: OffscreenCanvas) => void
  signal: AbortSignal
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

/** Saves the OSD on a transparent background, for the same moments as the frames of the video. */
export async function exportOsd(options: ExportOsdOptions) {
  const { size, output, onProgress, signal } = options
  const pieces = options.pieces.map(alignPiece)
  const duration = pieces.reduce((sum, { from, to }) => sum + to - from, 0)
  const { timescale } = pieces[0].video.video
  const canvas = new OffscreenCanvas(size.width, size.height)
  // Reading is slower without the graphics card, although the option promises the opposite.
  const context = canvas.getContext('2d', { willReadFrequently: false })!
  const encoder = createFrameEncoder(size)
  const writer = new VideoWriter(output, { ...size, timescale, sample: 'ap4h' }, null)
  let start = 0
  let restedAt = performance.now()

  await writer.start()

  for (const { video, composer, frameStep, from, to } of pieces) {
    const frames = framesIn(video.video, { from, to }).filter((_, i) => i % frameStep === 0)
    let isFirst = true

    for (const frame of frames) {
      const time = frame.time / video.video.timescale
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

    start += to - from
  }

  await writer.finish(duration)
}
