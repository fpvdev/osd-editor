import { ChevronDownIcon } from 'lucide-react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ALL_GOGGLES, type GogglesId } from '@/lib/ardupilot/goggles'
import { CAMERAS, type CameraId } from '@/lib/osd/display'

interface ViewOptionsProps {
  goggles: GogglesId
  camera: CameraId
  onGoggles: (goggles: GogglesId) => void
  onCamera: (camera: CameraId) => void
}

const labelOf = (options: readonly { id: string; label: string }[], id: string) =>
  options.find((option) => option.id === id)?.label

export function ViewOptions({ goggles, camera, onGoggles, onCamera }: ViewOptionsProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" title="Goggles and camera">
          {labelOf(ALL_GOGGLES, goggles)}
          <span className="text-muted-foreground max-sm:sr-only">{labelOf(CAMERAS, camera)}</span>
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 max-w-[calc(100vw-2rem)] gap-4 p-4">
        <div className="space-y-1.5">
          <p className="font-medium">Goggles</p>
          <ChoiceSelect
            label="Goggles"
            options={ALL_GOGGLES}
            value={goggles}
            className="w-full"
            onChange={onGoggles}
          />
        </div>
        <div className="space-y-1.5">
          <p className="font-medium">Camera</p>
          <ChoiceSelect
            label="Camera"
            options={CAMERAS}
            value={camera}
            className="w-full"
            onChange={onCamera}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
