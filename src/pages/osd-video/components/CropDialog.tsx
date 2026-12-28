import { useEffect, useRef, useState, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { FIRST_CROP, largestCrop } from '@/lib/video/crop'
import type { Rect, Size } from '@/lib/video/frame'

import { CropStage } from './CropStage'

const FREE = 'Free'

const ASPECTS = [
  { id: FREE, aspect: null },
  { id: '16:9', aspect: 16 / 9 },
  { id: '4:3', aspect: 4 / 3 },
  { id: '1:1', aspect: 1 },
  { id: '4:5', aspect: 4 / 5 },
  { id: '9:16', aspect: 9 / 16 },
]

const TOLERANCE = 0.001
const MAX_CANVAS_WIDTH = 1280

/** The aspect that the crop was made with. */
function aspectIdOf({ width, height }: Rect, videoAspect: number) {
  const shown = (width / height) * videoAspect
  const known = ASPECTS.find(({ aspect }) => aspect && Math.abs(aspect - shown) < TOLERANCE)

  return known?.id ?? FREE
}

interface CropDialogProps {
  video: RefObject<HTMLVideoElement | null>
  size: Size
  crop: Rect | null
  onChoose: (crop: Rect) => void
  onClose: () => void
}

export function CropDialog({ video, size, crop: initial, onChoose, onClose }: CropDialogProps) {
  const videoAspect = size.width / size.height
  const canvas = useRef<HTMLCanvasElement>(null)
  const [crop, setCrop] = useState(initial ?? FIRST_CROP)
  const [aspectId, setAspectId] = useState(initial ? aspectIdOf(initial, videoAspect) : FREE)
  const canvasWidth = Math.min(MAX_CANVAS_WIDTH, size.width)

  const ratioOf = (id: string) => {
    const aspect = ASPECTS.find((item) => item.id === id)?.aspect

    return aspect ? aspect / videoAspect : null
  }

  const chooseAspect = (id: string) => {
    const ratio = ratioOf(id)

    setAspectId(id)

    if (ratio !== null) {
      setCrop(largestCrop(ratio))
    }
  }

  useEffect(() => {
    const context = canvas.current?.getContext('2d')

    if (context && video.current) {
      context.drawImage(video.current, 0, 0, context.canvas.width, context.canvas.height)
    }
  }, [video])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Crop the video</DialogTitle>
          <DialogDescription>
            The whole OSD is placed inside of the part you keep.
          </DialogDescription>
        </DialogHeader>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Aspect ratio"
          value={aspectId}
          onValueChange={(id) => id && chooseAspect(id)}
          className="flex-wrap"
        >
          {ASPECTS.map(({ id }) => (
            <ToggleGroupItem key={id} value={id}>
              {id}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div
          className="mx-auto w-full px-1.5 py-1.5"
          style={{ maxWidth: `calc((100svh - 21rem) * ${videoAspect})` }}
        >
          <CropStage crop={crop} ratio={ratioOf(aspectId)} onChange={setCrop}>
            <canvas
              ref={canvas}
              width={canvasWidth}
              height={Math.round(canvasWidth / videoAspect)}
              className="block w-full bg-black"
            />
          </CropStage>
        </div>
        <DialogFooter className="sm:items-center">
          <span className="mr-auto text-sm text-muted-foreground tabular-nums">
            {Math.round(crop.width * size.width)} × {Math.round(crop.height * size.height)}
          </span>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => onChoose(crop)}>Crop</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
