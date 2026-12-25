import { useState, type ReactNode } from 'react'

import { ColorField } from '@/components/Fields'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { AiTask } from '@/lib/edit/askAi'
import { cn } from '@/lib/utils'

import { AskAi } from './AskAi'

const CUSTOM = 'custom'

export interface StyleFieldProps<Style> {
  /** Shown instead of the label. */
  title?: ReactNode
  /** Nothing is selected when it is null. */
  value: Style | null
  color: string
  onChange: (style: Style) => void
  onColorChange: (color: string) => void
}

interface StyleSelectProps<Id extends string, Drawing extends object> extends StyleFieldProps<
  Id | Drawing
> {
  label: string
  task: AiTask<Drawing>
  options: { id: Id; label: string }[]
  /** Draws what is inside a tile. */
  sample: (style: Id | Drawing, label: string) => ReactNode
  className: string
  /** Added when there is one more tile for a drawing from outside. */
  customClassName: string
}

/** Offers the styles of the app and one more that an assistant has drawn. */
export function StyleSelect<Id extends string, Drawing extends object>(
  props: StyleSelectProps<Id, Drawing>,
) {
  const { label, title, task, options, sample, value, color, onChange, onColorChange } = props
  const [custom, setCustom] = useState(typeof value === 'object' ? value : null)

  const tiles: { id: string; label: string; style: Id | Drawing }[] = options.map((option) => ({
    ...option,
    style: option.id,
  }))

  const customValue = value ? CUSTOM : ''

  if (custom) {
    tiles.push({ id: CUSTOM, label: 'From AI', style: custom })
  }

  return (
    <div className="space-y-2">
      <div className="-my-1 flex items-center gap-1">
        <div className="mr-auto">
          {title ?? <span className="text-sm font-medium">{label}</span>}
        </div>
        <AskAi
          task={task}
          onDraw={(drawing) => {
            setCustom(drawing)
            onChange(drawing)
          }}
        />
        <ColorField isSmall label="Color" value={color} onChange={onColorChange} />
      </div>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        aria-label={label}
        value={typeof value === 'string' ? value : customValue}
        onValueChange={(id) => {
          const tile = tiles.find((option) => option.id === id)

          if (tile) {
            onChange(tile.style)
          }
        }}
        className={cn(
          'mt-1.5 grid w-full short:mt-1',
          props.className,
          custom && props.customClassName,
        )}
      >
        {tiles.map((tile) => (
          <ToggleGroupItem
            key={tile.id}
            value={tile.id}
            aria-label={tile.label}
            title={tile.label}
            className="h-auto w-full min-w-0 flex-col gap-1 px-1 py-1.5 font-normal low:py-1 data-[state=on]:border-primary data-[state=on]:ring-1 data-[state=on]:ring-primary"
          >
            {sample(tile.style, tile.id === CUSTOM ? 'AI' : tile.label)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
