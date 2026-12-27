import { SlidersHorizontalIcon } from 'lucide-react'
import { useState } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { CheckField } from '@/components/Fields'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Changes } from '@/hooks/useParamChanges'
import { gridLabel, RESOLUTIONS, resolutionOf } from '@/lib/ardupilot/goggles'
import { copyScreen, fitScreen, type Measures } from '@/lib/ardupilot/layout'
import { param, SCREENS, type Params } from '@/lib/ardupilot/params'
import type { Grid } from '@/lib/osd/display'

const GRID_OPTIONS = RESOLUTIONS.map((grid, i) => ({ id: String(i), label: gridLabel(grid) }))
const RESOLUTION_OPTIONS = GRID_OPTIONS.map(({ id, label }) => ({ id, label: `${id}: ${label}` }))

/** The grid the elements were placed for, which can be larger than OSDn_TXT_RES tells. */
function guessGrid(params: Params, screen: number, measures: Measures) {
  const areas = [...measures.values()].map(({ area }) => area)

  const isEnough = ({ columns, rows }: Grid) =>
    areas.every(({ x, y, ...size }) => x + size.columns <= columns && y + size.rows <= rows)

  const resolution = resolutionOf(params, screen)

  if (RESOLUTIONS[resolution] && isEnough(RESOLUTIONS[resolution])) {
    return resolution
  }

  const bySize = [0, 1, 3, 2]

  return bySize.find((i) => isEnough(RESOLUTIONS[i])) ?? 2
}

interface ScreenOptionsProps {
  params: Params
  screen: number
  measures: Measures
  /** The grid of the goggles. */
  grid: Grid
  isAnalog: boolean
  onApply: (changes: Changes) => void
}

export function ScreenOptions(props: ScreenOptionsProps) {
  const { params, screen, measures, grid, isAnalog, onApply } = props
  const [from, setFrom] = useState<string | null>(null)
  const prefix = `OSD${screen}`
  const source = from ?? String(guessGrid(params, screen, measures))

  const others = SCREENS.filter((other) => other !== screen).map((other) => ({
    id: String(other),
    label: `Screen ${other}`,
  }))

  return (
    <Popover onOpenChange={() => setFrom(null)}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          aria-label="Screen options"
          title={`Options of screen ${screen}`}
        >
          <SlidersHorizontalIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] gap-5 p-4">
        <CheckField
          checked={param(params, `${prefix}_ENABLE`) !== 0}
          onChange={(isOn) => onApply([[`${prefix}_ENABLE`, isOn ? 1 : 0]])}
        >
          Use screen {screen}
        </CheckField>
        {!isAnalog && (
          <div className="space-y-1.5">
            <p className="font-medium">Grid for the goggles</p>
            <ChoiceSelect
              label={`${prefix}_TXT_RES`}
              options={RESOLUTION_OPTIONS}
              value={String(resolutionOf(params, screen))}
              className="w-full"
              onChange={(value) => onApply([[`${prefix}_TXT_RES`, Number(value)]])}
            />
            <p className="text-xs text-pretty text-muted-foreground">
              {prefix}_TXT_RES. DJI and Walksnail ignore it, HDZero and wtfos change the grid. Value
              3 needs ArduPilot 4.8, except for wtfos.
            </p>
          </div>
        )}
        <div className="space-y-1.5">
          <p className="font-medium">Move the layout to another grid</p>
          <div className="flex items-center gap-2">
            <ChoiceSelect
              label="Made for"
              options={GRID_OPTIONS}
              value={source}
              className="flex-1"
              onChange={setFrom}
            />
            <Button
              variant="secondary"
              onClick={() => onApply(fitScreen(params, screen, RESOLUTIONS[Number(source)], grid))}
            >
              Fit to {gridLabel(grid)}
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="font-medium">Copy from another screen</p>
          <ChoiceSelect
            label="Copy from"
            options={others}
            value={undefined}
            placeholder="Choose a screen"
            className="w-full"
            onChange={(other) => onApply(copyScreen(params, Number(other), screen))}
          />
        </div>
      </PopoverContent>
    </Popover>
  )
}
