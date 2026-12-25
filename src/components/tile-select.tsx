import type { ReactNode } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

interface TileSelectProps<Id extends string> {
  label: string
  /** Shown instead of the label. */
  title?: ReactNode
  /** Nothing is selected when it is null. */
  value: Id | null
  options: { id: Id; label: string; content: ReactNode }[]
  className: string
  onChange: (id: Id) => void
}

export function TileSelect<Id extends string>(props: TileSelectProps<Id>) {
  const { label, title, value, options, className, onChange } = props
  return (
    <div className="space-y-2">
      {title ?? <span className="text-sm font-medium">{label}</span>}
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        aria-label={label}
        value={value ?? ''}
        onValueChange={(id) => id && onChange(id as Id)}
        className={cn('mt-1.5 grid w-full short:mt-1', className)}
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option.id}
            value={option.id}
            aria-label={option.label}
            title={option.label}
            className="h-auto w-full flex-col gap-1 px-1 py-1.5 font-normal low:py-1 data-[state=on]:border-primary data-[state=on]:ring-1 data-[state=on]:ring-primary"
          >
            {option.content}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  )
}
