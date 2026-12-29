import { ImportIcon, SlidersHorizontalIcon } from 'lucide-react'
import { useState } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { fitScreen, guessGrid, type LayoutScreen, type Measures } from '@/lib/osd/layout'
import type { OsdModel } from '@/lib/osd/model'
import { gridLabel, GRIDS } from '@/lib/osd/model'
import type { Changes } from '@/lib/values'

import { CheckSettingField, ChoiceSettingField } from './SettingFields'

const GRID_OPTIONS = GRIDS.map((grid) => ({ id: gridLabel(grid), label: gridLabel(grid) }))

interface ScreenOptionsProps {
  target: LayoutScreen<OsdModel>
  measures: Measures
  isAnalog: boolean
  onApply: (changes: Changes) => void
  onImport: () => void
}

export function ScreenOptions(props: ScreenOptionsProps) {
  const { target, measures, isAnalog, onApply, onImport } = props
  const { model, values, screen, display } = target
  const [from, setFrom] = useState<string | null>(null)
  const source = from ?? gridLabel(guessGrid(model, measures, model.gridOf(values, screen)))
  const { checks, choices } = model.screenSettings(values, screen, isAnalog)
  const current = model.screens.find(({ id }) => id === screen)!

  const others = model.screens
    .filter(({ id }) => id !== screen)
    .map(({ id, label }) => ({ id: String(id), label }))

  const fit = () => {
    const made = GRIDS.find((grid) => gridLabel(grid) === source)!

    onApply(fitScreen(target, made, display.visible))
  }

  return (
    <Popover onOpenChange={() => setFrom(null)}>
      <Hint text={`Options of ${current.label.toLowerCase()}`}>
        <PopoverTrigger asChild>
          <Button variant="outline" size="icon" aria-label="Screen options">
            <SlidersHorizontalIcon />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] gap-5 p-4">
        {checks.map((setting) => (
          <CheckSettingField key={setting.name} setting={setting} onApply={onApply} />
        ))}
        {choices.map((setting) => (
          <ChoiceSettingField key={setting.name} setting={setting} onApply={onApply} />
        ))}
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
            <Button variant="secondary" onClick={fit}>
              Fit to {gridLabel(display.visible)}
            </Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="font-medium">Copy the elements from</p>
          <ChoiceSelect
            label="Copy from"
            options={others}
            value={undefined}
            placeholder="Choose where from"
            className="w-full"
            onChange={(other) => onApply(model.copyScreen(values, Number(other), screen))}
          />
          <Button variant="secondary" className="w-full" onClick={onImport}>
            <ImportIcon />
            Import from another layout
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
