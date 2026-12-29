import type { Clip } from './clips'
import { createComposer, type OsdSource } from './compose'
import type { EncoderFormat } from './encoder'
import { exportOsd } from './exportOsd'
import { exportVideo } from './exportVideo'
import type { Size, VideoFrameLayout } from './frame'
import type { OsdScreen } from './layer'
import type { SaveJob } from './output'
import { cutClips, framerateOf, type ClipCut, type Range } from './pieces'

export interface SavedFile {
  name: string
  /** Seconds. */
  duration: number
  write: (job: SaveJob) => Promise<void>
}

/** The OSD for several clips. */
export type ClipsOsd = Pick<OsdSource, 'font'> & {
  /** The cuts are all that is in the file. */
  screenOf: (id: number, cuts: ClipCut[]) => OsdScreen
  osdAt: (clip: Clip, time: number) => ReturnType<OsdSource['osdAt']>
  /** Loads what the screens show from the internet. */
  load?: (cuts: ClipCut[], signal: AbortSignal) => Promise<void>
}

interface SavedFileOptions {
  name: string
  clips: Clip[]
  /** Seconds of the clips, as if they were one. */
  range: Range
  osd: ClipsOsd
  layout: VideoFrameLayout
  size: Size
  /** Null for the same frames as in the video. */
  framerate: number | null
  /** Without it only the OSD is saved. */
  format: EncoderFormat | null
}

export function createSavedFile(options: SavedFileOptions): SavedFile {
  const { name, clips, range, osd, layout, size, framerate, format } = options

  const cuts = cutClips(clips, range)

  const pieces = cuts.map(({ clip, from, to }) => ({
    video: clip.video,
    frameStep:
      format && framerate ? Math.max(1, Math.round(framerateOf(clip.video) / framerate)) : 1,
    from,
    to,
    composer: createComposer({
      osd: {
        font: osd.font,
        screenOf: (id) => osd.screenOf(id, cuts),
        osdAt: (time) => osd.osdAt(clip, time),
      },
      layout,
      size,
    }),
  }))

  return {
    name: `${name}_osd`,
    duration: range.to - range.from,
    write: async (job) => {
      await osd.load?.(cuts, job.signal)

      return format
        ? exportVideo({ ...job, pieces, format })
        : exportOsd({ ...job, pieces, size, framerate })
    },
  }
}
