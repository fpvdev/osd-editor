import { DownloadIcon } from 'lucide-react'

import { DonateNote } from '@/components/DonateNote'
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
import { withoutExtension } from '@/lib/fileName'
import type { Clip } from '@/lib/video/clips'
import { canEncode } from '@/lib/video/encoder'
import type { VideoFrameLayout } from '@/lib/video/frame'
import { canWriteToDisk, type VideoExtension } from '@/lib/video/output'
import type { Range } from '@/lib/video/pieces'
import { describeWait, megabytes } from '@/lib/video/saveOptions'
import { createSavedFile, type ClipsOsd } from '@/lib/video/savedFile'

import { useSaveChoices } from '../hooks/useSaveChoices'
import { useSaveSpeed } from '../hooks/useSaveSpeed'
import { useSaveVideo } from '../hooks/useSaveVideo'

import { CreditNote } from './CreditNote'
import { SaveFields } from './SaveFields'
import { SavingProgress } from './SavingProgress'

const OSD_NOTE =
  'A MOV in ProRes 4444 with a transparent background, to put it over the video in a video editor'

/** Seconds of the video that are tried to tell how long the saving takes. */
const SAMPLE_LENGTH = 10

const fileNameOf = ({ video }: Clip) => withoutExtension(video.file.name)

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
  isSyncing: boolean
  layout: VideoFrameLayout
  osd: ClipsOsd
  /** The authors of the map in the OSD. */
  credit?: string
  /** What is chosen on the timeline of the open clips. */
  chosenRange: Range | null
  /** At which second of a clip the log ends. Null when only the video tells the time. */
  logEndIn: ((clip: Clip) => number) | null
  onClose: () => void
}

export function SaveVideoDialog(props: SaveVideoDialogProps) {
  const { name, clips, clip, isAll, hasVideo, isSyncing, layout, osd, chosenRange } = props
  const { credit, logEndIn, onClose } = props
  const choices = useSaveChoices({ clips, clip, isAll, hasVideo, layout, chosenRange, logEndIn })
  const { isVideo, isSeparate, savedClips, range, size, framerate, format, bitrate } = choices
  const saving = useSaveVideo()
  const isSaving = saving.status === 'saving'
  const isDone = saving.status === 'done'
  const isReady = !isVideo || format !== null
  const extension: VideoExtension = isVideo ? 'mp4' : 'mov'
  const length = range.to - range.from

  const describeFile = (fileName: string, fileClips: Clip[], part: Range) =>
    createSavedFile({
      name: fileName,
      clips: fileClips,
      range: part,
      osd,
      layout,
      size,
      framerate,
      format,
    })

  /** From the middle, as nothing changes before the takeoff. */
  const describeSample = () => {
    const from = range.from + Math.max(0, length - SAMPLE_LENGTH) / 2

    return describeFile(name, savedClips, { from, to: Math.min(range.to, from + SAMPLE_LENGTH) })
  }

  const note = hasVideo ? `Original: ${choices.original}` : OSD_NOTE

  const settings = [
    ...[choices.content, size.width, size.height, framerate],
    ...[savedClips.length, isSeparate, range.from, range.to],
    ...(isVideo ? [format?.label, bitrate] : []),
  ]

  const speed = useSaveSpeed(
    isReady && !isSyncing && saving.status === 'idle' ? settings.join() : null,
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
      : [describeFile(name, savedClips, range)]

    void saving.save(files, extension)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent
        showCloseButton={!isSaving}
        className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{isVideo ? 'Save the video' : 'Save the OSD'}</DialogTitle>
          <DialogDescription className={isDone ? 'sr-only' : undefined}>
            {isSaving ? choices.saved : note}
          </DialogDescription>
        </DialogHeader>

        {isDone && (
          <div role="status" className="flex flex-col items-center gap-1 py-6 text-center">
            <StatusIcon status="done" />
            <p className="text-base font-medium">{isVideo ? 'Video' : 'OSD'} saved</p>
            <p className="max-w-full wrap-anywhere text-muted-foreground">
              {isSeparate ? `${clips.length} files` : `${name}_osd.${extension}`}
            </p>
            <DonateNote className="mt-4" />
          </div>
        )}
        {isDone && credit && <CreditNote credit={credit} />}
        {isSaving && (
          <SavingProgress
            preview={saving.preview}
            aspect={layout.aspect}
            isTransparent={!isVideo}
            progress={saving.progress}
            timeLeft={saving.timeLeft}
          />
        )}
        {!isDone && !isSaving && <SaveFields choices={choices} hasVideo={hasVideo} />}

        {((isVideo && !canEncode) || choices.isUnsupported) && (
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
