import { readCrop, writeCrop } from '@/lib/video/crop'
import { framesFor, usualFrame, type FrameId, type Rect, type Size } from '@/lib/video/frame'

import type { VideoSettings } from '../videoSettings'

/** What the saved video shows of the camera image. */
export function useFrameChoice(video: Size, { settings, change }: VideoSettings) {
  const frames = framesFor(video)
  const crop = readCrop(settings.crop)
  const usual = usualFrame(video)
  const stored = frames.find(({ id }) => id === settings.frame)?.id ?? usual
  const id = stored === 'crop' && !crop ? usual : stored

  return {
    frames,
    id,
    crop,
    choose: (frame: FrameId) => change({ frame }),
    chooseCrop: (next: Rect) => change({ frame: 'crop', crop: writeCrop(next) }),
  }
}

export type FrameChoice = ReturnType<typeof useFrameChoice>
