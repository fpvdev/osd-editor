import { useMemo, useState } from 'react'

import { formatTime } from '@/lib/time'
import { startOf, type Clip } from '@/lib/video/clips'
import { CODEC_LABELS, codecLabel } from '@/lib/video/encoder'
import type { VideoFrameLayout } from '@/lib/video/frame'
import { createNextClip } from '@/lib/video/logClips'
import { canJoin, framerateOf, type Range } from '@/lib/video/pieces'
import {
  bitrateForFrames,
  describeFramerate,
  describeSize,
  megabits,
  megabytes,
  osdFrameRates,
  osdSizes,
  qualitiesOf,
  suggestedOsdSize,
  videoFrameRates,
  videoSizes,
  type QualityId,
} from '@/lib/video/saveOptions'

import { useEncoders } from './useEncoders'

const FILES = [
  { id: 'joined', label: 'All parts in one file' },
  { id: 'separate', label: 'A file for every part' },
] as const

type FilesId = (typeof FILES)[number]['id'] | 'current'
type TimeId = 'whole' | 'log' | 'chosen'
/** A shorter rest of the log is not worth a choice. In seconds. */
const MIN_REST = 1

export type ContentId = 'video' | 'osd'

interface SaveChoicesOptions {
  clips: Clip[]
  /** The one that is open. */
  clip: Clip
  /** All parts are open. */
  isAll: boolean
  hasVideo: boolean
  layout: VideoFrameLayout
  /** What is chosen on the timeline of the open clips. */
  chosenRange: Range | null
  /** At which second of a clip the log ends. Null when only the video tells the time. */
  logEndIn: ((clip: Clip) => number) | null
}

/** What is saved and how. Each choice has what its field needs. */
export function useSaveChoices(props: SaveChoicesOptions) {
  const { clips, clip, isAll, hasVideo, layout, chosenRange, logEndIn } = props
  const track = clip.video.video
  const [content, setContent] = useState<ContentId>(hasVideo ? 'video' : 'osd')
  const isVideo = content === 'video'

  const hasParts = clips.length > 1 && canJoin(clips)
  const [filesId, setFilesId] = useState<FilesId>(hasParts && isAll ? 'joined' : 'current')
  const chosenClips = filesId === 'current' ? [clip] : clips
  const lastClip = chosenClips[chosenClips.length - 1]
  const duration = startOf(chosenClips, chosenClips.length)
  const currentPart = { id: 'current', label: `Only ${clip.label.toLowerCase()}` } as const

  /** How long the log goes on after the video. */
  const restLength = logEndIn ? logEndIn(lastClip) - lastClip.video.duration : 0
  const hasRest = !isVideo && restLength >= MIN_REST

  const [chosenTimeId, setTimeId] = useState<TimeId>(chosenRange ? 'chosen' : 'whole')
  const timeId = chosenTimeId === 'log' && !hasRest ? 'whole' : chosenTimeId
  // The timeline has the same clips only when what is open is saved.
  const isAsOpen = filesId === (isAll ? 'joined' : 'current')
  const isTrimmed = chosenRange !== null && isAsOpen && timeId === 'chosen'
  const isToLogEnd = isAsOpen && timeId === 'log'

  const rest = useMemo(
    () => (isToLogEnd ? createNextClip(lastClip, restLength) : null),
    [isToLogEnd, lastClip, restLength],
  )
  const savedClips = rest ? [...chosenClips, rest] : chosenClips

  const times: { id: TimeId; label: string; isDisabled?: boolean }[] = [
    { id: 'whole', label: `${hasVideo ? 'Whole video' : 'Everything'}, ${formatTime(duration)}` },
    ...(hasRest
      ? [
          {
            id: 'log' as const,
            label: `To the end of the log, ${formatTime(duration + restLength)}`,
          },
        ]
      : []),
    chosenRange
      ? {
          id: 'chosen',
          label: `Chosen, ${formatTime(chosenRange.from, 1)} – ${formatTime(chosenRange.to, 1)}`,
        }
      : { id: 'chosen', label: 'Chosen, set it on the timeline', isDisabled: true },
  ]

  const sizes = isVideo ? videoSizes(track, layout) : osdSizes(track, layout, hasVideo)
  const [sizeId, setSizeId] = useState<string | null>(null)
  const size =
    sizes.find(({ id }) => id === sizeId) ?? (isVideo ? sizes[0] : suggestedOsdSize(sizes))
  const { width, height } = size

  const originalFramerate = framerateOf(clip.video)
  const frameRates = isVideo
    ? videoFrameRates(originalFramerate)
    : osdFrameRates(hasVideo ? originalFramerate : null)
  const [frameRateId, setFrameRateId] = useState<string | null>(null)
  const frameRate = frameRates.find(({ id }) => id === frameRateId) ?? frameRates[0]
  const framerate = frameRate.framerate ?? originalFramerate

  const fileSize = chosenClips.reduce((sum, { video }) => sum + video.file.size, 0)
  const originalBitrate = (fileSize * 8) / duration
  // Smaller pictures need more bytes for a pixel, so it does not go by their area.
  const scale = Math.min(1, Math.max(width / track.width, height / track.height))
  const qualities = qualitiesOf(
    originalBitrate * scale * bitrateForFrames(framerate / originalFramerate),
  )
  const [qualityId, setQualityId] = useState<QualityId>('same')
  const { bitrate } = qualities.find(({ id }) => id === qualityId)!

  const originalCodec = codecLabel(track.codec)
  const [codec, setCodec] = useState(originalCodec)
  const formats = useEncoders(width, height, bitrate, framerate)
  const format = formats?.find(({ label }) => label === codec) ?? formats?.[0] ?? null

  const codecs = CODEC_LABELS.map((label) => {
    const isDisabled = formats !== null && !formats.some((item) => item.label === label)

    return { id: label, label: isDisabled ? `${label}, not for this size` : label, isDisabled }
  })

  const picture = `${describeSize(track)}, ${describeFramerate(originalFramerate)}`
  const savedPicture = `${describeSize(size)}, ${describeFramerate(framerate)}`

  return {
    content,
    setContent,
    isVideo,
    /** No browser format fits the settings. */
    isUnsupported: isVideo && formats?.length === 0,
    /** The codec and the bitrate of the video say nothing about a file with only the OSD. */
    original: isVideo
      ? `${originalCodec}, ${picture}, ${megabits(originalBitrate)}, ${megabytes(fileSize)}`
      : picture,
    saved: isVideo
      ? `${format?.label}, ${savedPicture}, ${megabits(bitrate)}`
      : `ProRes 4444, ${savedPicture}`,
    /** The log can go on after the video. */
    savedClips,
    isSeparate: filesId === 'separate',
    range: isTrimmed ? chosenRange : { from: 0, to: startOf(savedClips, savedClips.length) },
    size,
    framerate: frameRate.framerate,
    bitrate,
    /** Null for the OSD and until the formats of the browser are known. */
    format: isVideo ? format : null,
    fields: {
      size: { options: sizes, value: size.id, onChange: setSizeId },
      frameRate: frameRates.length > 1 && {
        options: frameRates,
        value: frameRate.id,
        onChange: setFrameRateId,
      },
      quality: isVideo && { options: qualities, value: qualityId, onChange: setQualityId },
      codec: isVideo && { options: codecs, value: format?.label ?? codec, onChange: setCodec },
      parts: hasParts && {
        options: [...FILES, currentPart],
        value: filesId,
        onChange: setFilesId,
      },
      time: isAsOpen && { options: times, value: timeId, onChange: setTimeId },
    },
  }
}

export type SaveChoices = ReturnType<typeof useSaveChoices>
