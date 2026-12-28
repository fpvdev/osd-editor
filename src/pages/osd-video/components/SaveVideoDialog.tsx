import { DownloadIcon } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ChoiceCards } from '@/components/ChoiceCards'
import { ProgressLine } from '@/components/ProgressLine'
import { StatusIcon } from '@/components/StatusIcon'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { Clip } from '@/lib/video/clips'
import { createComposer, type OsdSource } from '@/lib/video/compose'
import {
  canEncode,
  CODEC_LABELS,
  codecLabel,
  findEncoders,
  type EncoderFormat,
} from '@/lib/video/encoder'
import { exportOsd } from '@/lib/video/exportOsd'
import { exportVideo } from '@/lib/video/exportVideo'
import { frameSize, type Size, type VideoFrameLayout } from '@/lib/video/frame'
import { canWriteToDisk, type VideoExtension } from '@/lib/video/output'
import { canJoin, cutClips, framerateOf, type Range } from '@/lib/video/pieces'

import { useSaveSpeed } from '../hooks/useSaveSpeed'
import { useSaveVideo, type SavedFile } from '../hooks/useSaveVideo'

import { SelectField } from './SelectField'

const PREVIEW_WIDTH = 960

/** The height of a wide video and the width of a tall one. */
const SHORT_SIDES = [2160, 1440, 1080, 720]
/** Fonts are drawn for Full HD, so a larger OSD has no more details. */
const MAX_OSD_SIDE = 1080
/** Encoders do not take wider videos. */
const MAX_WIDTH = 4096

const QUALITIES = [
  { id: 'same', label: 'Like the original', rate: 1 },
  { id: 'medium', label: 'Medium', rate: 0.4 },
] as const

const FRAME_STEPS = [1, 2, 4]
const MIN_FRAMERATE = 23

const CONTENTS = [
  {
    id: 'video',
    label: 'Video with the OSD',
    note: 'Ready to watch and share',
    value: 'MP4',
  },
  {
    id: 'osd',
    label: 'Only the OSD',
    note: 'With a transparent background, to put it over the video in a video editor',
    value: 'MOV, ProRes 4444',
  },
]

const OSD_NOTE =
  'A MOV in ProRes 4444 with a transparent background, to put it over the video in a video editor'

const FILES = [
  { id: 'joined', label: 'All parts in one file' },
  { id: 'separate', label: 'A file for every part' },
] as const

type FilesId = (typeof FILES)[number]['id'] | 'current'
type TimeId = 'whole' | 'chosen'
type QualityId = (typeof QUALITIES)[number]['id']

const MIN_BITRATE = 8e6
const MAX_BITRATE = 150e6

const megabits = (bitrate: number) => `${Math.round(bitrate / 1e6)} Mbps`

const megabytes = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.ceil(bytes / 1e6)} MB`

/** The first size keeps the pixels of the video if it can, and the others are usual sizes below it. */
function sizesOf(track: Size, { aspect, video }: VideoFrameLayout, maxSide = Infinity) {
  const toHeight = (side: number) => side / Math.min(1, aspect)
  const height = Math.min(track.height / video.height, toHeight(maxSide))
  const maxWidth = video.width === 1 ? Math.max(MAX_WIDTH, track.width) : MAX_WIDTH

  const sizes = [height, ...SHORT_SIDES.map(toHeight)]
    .filter((item) => item <= height)
    .map((item) => frameSize(aspect, item))
    .filter(({ width }) => width <= maxWidth)

  const usable = sizes.length > 0 ? sizes : [frameSize(aspect, MAX_WIDTH / aspect)]
  const unique = new Map(usable.map((size) => [String(size.height), size]))

  return [...unique].map(([id, size]) => ({
    ...size,
    id,
    label: `${size.width} × ${size.height}`,
  }))
}

const frameRatesOf = (framerate: number) =>
  FRAME_STEPS.filter((step) => step === 1 || framerate / step >= MIN_FRAMERATE).map((step) => ({
    id: String(step),
    label: `${Math.round(framerate / step)} fps`,
    framerate: framerate / step,
    // Fewer frames need fewer bytes, but there is more movement between them.
    rate: step ** -0.6,
  }))

interface SaveVideoDialogProps {
  name: string
  clips: Clip[]
  /** The one that is open. */
  clip: Clip
  /** All parts are open. */
  isAll: boolean
  /** Without a video only the OSD can be saved. */
  hasVideo: boolean
  /** It slows the saving down, so the time cannot be told yet. */
  isMatching: boolean
  layout: VideoFrameLayout
  osd: Omit<OsdSource, 'osdAt'> & {
    osdAt: (clip: Clip, time: number) => ReturnType<OsdSource['osdAt']>
  }
  /** What is chosen on the timeline of the open clips. */
  chosenRange: Range | null
  onClose: () => void
}

/** Seconds of the video that are tried to tell how long the saving takes. */
const SAMPLE_LENGTH = 10

function describeWait(seconds: number) {
  const minutes = Math.round(seconds / 60)

  if (seconds < 55) {
    return `${Math.max(1, Math.ceil(seconds / 5)) * 5} s`
  }

  return minutes < 60
    ? `${Math.max(1, minutes)} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

const fileNameOf = ({ video }: Clip) => video.file.name.replace(/\.\w+$/, '')

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export function SaveVideoDialog(props: SaveVideoDialogProps) {
  const { name, clips, clip, isAll, hasVideo, isMatching, layout, osd, chosenRange, onClose } =
    props
  const track = clip.video.video
  const hasParts = clips.length > 1 && canJoin(clips)
  const [filesId, setFilesId] = useState<FilesId>(hasParts && isAll ? 'joined' : 'current')
  const chosenClips = filesId === 'current' ? [clip] : clips
  const duration = sum(chosenClips.map(({ video }) => video.duration))
  const saving = useSaveVideo()
  const [content, setContent] = useState(hasVideo ? 'video' : 'osd')
  const isVideo = content === 'video'
  const sizes = sizesOf(track, layout, isVideo ? undefined : MAX_OSD_SIDE)
  const [sizeId, setSizeId] = useState<string | null>(null)
  const [qualityId, setQualityId] = useState<QualityId>('same')
  const frameRates = frameRatesOf(framerateOf(clip.video))
  const [frameRateId, setFrameRateId] = useState(frameRates[0].id)
  const [timeId, setTimeId] = useState<TimeId>(chosenRange ? 'chosen' : 'whole')
  // The timeline has the same clips only when what is open is saved.
  const isAsOpen = filesId === (isAll ? 'joined' : 'current')
  const isTrimmed = chosenRange !== null && isAsOpen && timeId === 'chosen'
  const range = isTrimmed ? chosenRange : { from: 0, to: duration }
  const [codec, setCodec] = useState(codecLabel(track.codec))
  const [formats, setFormats] = useState<EncoderFormat[] | null>(null)
  const format = formats?.find(({ label }) => label === codec) ?? formats?.[0]

  const size = sizes.find(({ id }) => id === sizeId) ?? sizes[0]
  const { width, height } = size
  const frameRate = frameRates.find(({ id }) => id === frameRateId)!
  const { framerate } = frameRate
  const fileSize = sum(chosenClips.map(({ video }) => video.file.size))
  const originalBitrate = (fileSize * 8) / duration
  // Smaller pictures need more bytes for a pixel, so it does not go by their area.
  const scale = Math.min(1, Math.max(width / track.width, height / track.height))

  const qualities = QUALITIES.map(({ id, label, rate }) => {
    const wanted = originalBitrate * scale * frameRate.rate * rate
    const bitrate = Math.round(Math.min(MAX_BITRATE, Math.max(MIN_BITRATE, wanted)))

    return { id, label: `${label}, ${megabits(bitrate)}`, bitrate }
  })

  const { bitrate } = qualities.find(({ id }) => id === qualityId)!

  const codecs = CODEC_LABELS.map((label) => {
    const isDisabled = formats !== null && !formats.some((item) => item.label === label)

    return { id: label, label: isDisabled ? `${label}, not for this size` : label, isDisabled }
  })

  const picture = `${track.width} × ${track.height}, ${frameRates[0].label}`

  // The codec and the bitrate of the video say nothing about a file with only the OSD.
  const original = isVideo
    ? `${codecLabel(track.codec)}, ${picture}, ${megabits(originalBitrate)}, ${megabytes(fileSize)}`
    : picture

  useEffect(() => {
    let isCurrent = true

    if (canEncode) {
      void findEncoders({ width, height, bitrate, framerate }).then(
        (found) => isCurrent && setFormats(found),
      )
    }

    return () => {
      isCurrent = false
    }
  }, [width, height, bitrate, framerate])

  const isSaving = saving.status === 'saving'
  const isDone = saving.status === 'done'
  const isSeparate = filesId === 'separate'
  const isReady = !isVideo || Boolean(format)
  const extension: VideoExtension = isVideo ? 'mp4' : 'mov'

  const currentPart = { id: 'current', label: `Only ${clip.label.toLowerCase()}` } as const

  const times: { id: TimeId; label: string; isDisabled?: boolean }[] = [
    { id: 'whole', label: `${hasVideo ? 'Whole video' : 'Everything'}, ${formatTime(duration)}` },
    chosenRange
      ? {
          id: 'chosen',
          label: `Chosen, ${formatTime(chosenRange.from, 1)} – ${formatTime(chosenRange.to, 1)}`,
        }
      : { id: 'chosen', label: 'Chosen, set it on the timeline', isDisabled: true },
  ]

  const describeFile = (fileName: string, fileClips: Clip[], part: Range): SavedFile => {
    const pieces = cutClips(fileClips, part).map((cut) => ({
      video: cut.clip.video,
      frameStep: Math.max(1, Math.round(framerateOf(cut.clip.video) / framerate)),
      from: cut.from,
      to: cut.to,
      composer: createComposer({
        osd: { ...osd, osdAt: (time) => osd.osdAt(cut.clip, time) },
        layout,
        size,
      }),
    }))

    return {
      name: `${fileName}_osd`,
      duration: part.to - part.from,
      write: async (job) => {
        if (!isVideo) {
          await exportOsd({ ...job, pieces, size })
        } else if (format) {
          await exportVideo({ ...job, pieces, format })
        }
      },
    }
  }

  const length = range.to - range.from

  /** From the middle, as nothing changes before the takeoff. */
  const describeSample = () => {
    const from = range.from + Math.max(0, length - SAMPLE_LENGTH) / 2

    return describeFile(name, chosenClips, { from, to: Math.min(range.to, from + SAMPLE_LENGTH) })
  }

  const settings = [content, width, height, framerate, filesId, range.from, range.to]
  const videoSettings = isVideo ? [format?.label, bitrate] : []

  const speed = useSaveSpeed(
    isReady && !isMatching && saving.status === 'idle'
      ? [...settings, ...videoSettings].join()
      : null,
    describeSample,
  )

  const savedBytes = isVideo ? bitrate / 8 : speed?.bytes

  const estimates = [
    savedBytes !== undefined && `About ${megabytes(savedBytes * length)}`,
    speed && `${describeWait(length / speed.rate)} to save`,
    speed === undefined && 'estimating the time…',
  ].filter(Boolean)

  const save = () => {
    const files = isSeparate
      ? clips.map((item) =>
          describeFile(fileNameOf(item), [item], { from: 0, to: item.video.duration }),
        )
      : [describeFile(name, chosenClips, range)]

    void saving.save(files, extension)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent
        showCloseButton={!isSaving}
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{hasVideo ? 'Save the video' : 'Save the OSD'}</DialogTitle>
          <DialogDescription className={isDone ? 'sr-only' : undefined}>
            {hasVideo ? `Original: ${original}` : OSD_NOTE}
          </DialogDescription>
        </DialogHeader>

        {isDone && (
          <div role="status" className="flex flex-col items-center gap-1 py-6 text-center">
            <StatusIcon status="done" />
            <p className="text-base font-medium">{isVideo ? 'Video' : 'OSD'} saved</p>
            <p className="max-w-full truncate text-muted-foreground">
              {isSeparate ? `${clips.length} files` : `${name}_osd.${extension}`}
            </p>
          </div>
        )}
        {isSaving && (
          <div className="space-y-3">
            <canvas
              ref={saving.preview}
              role="img"
              aria-label="The last saved frame"
              width={PREVIEW_WIDTH}
              height={Math.round(PREVIEW_WIDTH / layout.aspect)}
              className={cn(
                'mx-auto max-h-[45svh] max-w-full rounded-lg',
                isVideo ? 'bg-black' : 'backdrop-checker',
              )}
            />
            <ProgressLine label="Saving" value={saving.progress} />
            <p className="text-sm text-muted-foreground tabular-nums">
              {saving.timeLeft === null
                ? 'Keep this tab open'
                : `About ${formatTime(saving.timeLeft / 1000)} left. Keep this tab open`}
            </p>
          </div>
        )}
        {!isDone && !isSaving && (
          <>
            {hasVideo && (
              <ChoiceCards
                label="What to save"
                cards={CONTENTS}
                selected={content}
                onSelect={setContent}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2 sm:*:last:odd:col-span-full">
              <SelectField label="Size" options={sizes} value={size.id} onChange={setSizeId} />
              {frameRates.length > 1 && (
                <SelectField
                  label="Frame rate"
                  options={frameRates}
                  value={frameRateId}
                  onChange={setFrameRateId}
                />
              )}
              {isVideo && (
                <SelectField
                  label="Quality"
                  options={qualities}
                  value={qualityId}
                  onChange={setQualityId}
                />
              )}
              {isVideo && (
                <SelectField
                  label="Codec"
                  options={codecs}
                  value={format?.label ?? codec}
                  onChange={setCodec}
                />
              )}
              {hasParts && (
                <SelectField
                  label="Parts"
                  options={[...FILES, currentPart]}
                  value={filesId}
                  onChange={setFilesId}
                />
              )}
              {isAsOpen && (
                <SelectField label="Time" options={times} value={timeId} onChange={setTimeId} />
              )}
            </div>
          </>
        )}

        {isVideo && (!canEncode || formats?.length === 0) && (
          <p className="text-sm text-pretty text-destructive">
            This browser cannot save such a video. Use a new version of Chrome or Edge
            {canEncode && ', or choose a smaller size'}.
          </p>
        )}
        {!canWriteToDisk() && !isDone && (
          <p className="text-sm text-pretty text-muted-foreground">
            This browser keeps the whole video in memory until it is ready. For long videos use
            Chrome or Edge.
          </p>
        )}
        {saving.error && <p className="text-sm text-pretty text-destructive">{saving.error}</p>}

        <DialogFooter className="sm:items-center">
          {!isDone && !isSaving && isReady && (
            <span className="mr-auto text-sm text-muted-foreground tabular-nums first-letter:uppercase">
              {estimates.join(', ')}
            </span>
          )}
          {isSaving && (
            <Button variant="outline" onClick={saving.cancel}>
              Cancel
            </Button>
          )}
          {isDone && <Button onClick={onClose}>Done</Button>}
          {!isSaving && !isDone && (
            <Button disabled={!isReady} onClick={save}>
              <DownloadIcon />
              Save
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
