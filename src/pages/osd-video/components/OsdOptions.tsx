import { ChevronDownIcon } from 'lucide-react'

import { CheckField, SliderField } from '@/components/Fields'
import { NumberField } from '@/components/NumberField'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import { MAX_MARGIN, type OsdOptions as Options } from '../hooks/useOsdOptions'

export function OsdOptions({ options }: { options: Options }) {
  const { margin, setMargin, isSmooth, setSmooth } = options
  const { isAltitudeLimited, setAltitudeLimited, altitudeUnit } = options
  const { maxAltitude, setMaxAltitude } = options

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline">
          OSD options
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-88 max-w-[calc(100vw-2rem)] gap-4 p-4">
        <div className="space-y-1">
          <SliderField
            label="Margin"
            value={margin}
            min={0}
            max={MAX_MARGIN}
            step={1}
            format={(value) => `${value}%`}
            onChange={setMargin}
          />
          <p className="text-xs text-pretty text-muted-foreground">
            Moves the OSD away from the edges and makes it smaller.
          </p>
        </div>
        <div className="space-y-1">
          <CheckField checked={isSmooth} onChange={setSmooth}>
            Smooth horizon, compass and messages
          </CheckField>
          <p className="text-xs text-pretty text-muted-foreground">
            They move in every frame of the video. In the goggles they move in steps.
          </p>
        </div>
        <div className="space-y-1">
          <div className="-mt-1 flex h-7 items-center justify-between gap-2">
            <CheckField checked={isAltitudeLimited} onChange={setAltitudeLimited}>
              Max visible altitude
            </CheckField>
            {isAltitudeLimited && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <NumberField
                  label="Max visible altitude"
                  value={maxAltitude}
                  min={1}
                  max={99999}
                  className="h-7 w-16 text-right text-foreground tabular-nums"
                  onChange={setMaxAltitude}
                />
                {altitudeUnit}
              </div>
            )}
          </div>
          <p className="text-xs text-pretty text-muted-foreground">
            The altitude is hidden from this value up.
          </p>
        </div>
      </PopoverContent>
    </Popover>
  )
}
