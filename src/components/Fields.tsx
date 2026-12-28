import { useId, type ReactNode } from 'react'

import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { Effect } from '@/lib/edit/render'
import { cn } from '@/lib/utils'

interface SliderFieldProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  format?: (value: number) => string
  className?: string
  onChange: (value: number) => void
}

export function SliderField(props: SliderFieldProps) {
  const { label, value, format, className, onChange, ...range } = props

  return (
    <div
      className={cn(
        'grid grid-cols-[8rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm',
        className,
      )}
    >
      <span>{label}</span>
      <Slider
        aria-label={label}
        value={[value]}
        onValueChange={([next]) => onChange(next)}
        {...range}
      />
      <span className="text-right text-muted-foreground tabular-nums">
        {format?.(value) ?? value}
      </span>
    </div>
  )
}

interface ColorFieldProps {
  label: string
  /** Puts a small label before the color, for the title rows of settings. */
  isSmall?: boolean
  value: string
  onChange: (value: string) => void
}

export function ColorField({ label, isSmall, value, onChange }: ColorFieldProps) {
  const id = useId()

  return (
    <div className={cn('flex items-center gap-2', isSmall && 'flex-row-reverse gap-1.5')}>
      <input
        id={id}
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="size-4 shrink-0 cursor-pointer appearance-none overflow-hidden rounded-full border border-neutral-500 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default [&::-moz-color-swatch]:border-none [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:p-0"
      />
      <Label
        htmlFor={id}
        className={cn(
          'cursor-pointer font-normal',
          isSmall && 'py-1 text-xs text-muted-foreground',
        )}
      >
        {label}
      </Label>
    </div>
  )
}

interface CheckFieldProps {
  checked: boolean
  onChange: (checked: boolean) => void
  children: ReactNode
}

export function CheckField({ checked, onChange, children }: CheckFieldProps) {
  const id = useId()

  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(next) => onChange(next === true)} />
      <Label htmlFor={id} className="font-normal">
        {children}
      </Label>
    </div>
  )
}

const EFFECTS: { id: Effect['kind']; label: string }[] = [
  { id: 'shadow', label: 'Shadow' },
  { id: 'outline', label: 'Outline' },
]

interface EffectFieldProps {
  value: Effect
  onChange: (effect: Effect) => void
}

export function EffectField({ value, onChange }: EffectFieldProps) {
  const isShadow = value.kind === 'shadow'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          aria-label="Edge effect"
          value={value.kind}
          onValueChange={(kind) => kind && onChange({ ...value, kind: kind as Effect['kind'] })}
        >
          {EFFECTS.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ColorField
          label={isShadow ? 'Shadow color' : 'Outline color'}
          value={value.color}
          onChange={(color) => onChange({ ...value, color })}
        />
      </div>
      <SliderField
        label={isShadow ? 'Shadow size' : 'Outline width'}
        value={value.size}
        min={0}
        max={3}
        step={0.25}
        format={(size) => (size === 0 ? 'Off' : String(size))}
        onChange={(size) => onChange({ ...value, size })}
      />
    </div>
  )
}
