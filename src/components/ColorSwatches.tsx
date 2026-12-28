import { Hint } from '@/components/Hint'
import { cn } from '@/lib/utils'

const COLORS = [
  { label: 'White', color: '#ffffff' },
  { label: 'Black', color: '#000000' },
  { label: 'Green', color: '#6fdc5a' },
  { label: 'Yellow', color: '#ffd60a' },
  { label: 'Orange', color: '#ff9500' },
  { label: 'Red', color: '#ff453a' },
  { label: 'Pink', color: '#ff5ac8' },
  { label: 'Blue', color: '#4da3ff' },
]

const SWATCH =
  'size-5 shrink-0 cursor-pointer rounded-full border border-foreground/20 outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
const CHOSEN = 'ring-2 ring-foreground ring-offset-2 ring-offset-popover'
const ANY_COLOR = 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)'

interface ColorSwatchesProps {
  /** As #rrggbb. */
  value: string
  /** The color is dragged when it is not one of the shown ones. */
  onChange: (color: string, isDragged: boolean) => void
}

export function ColorSwatches({ value, onChange }: ColorSwatchesProps) {
  const isOwn = !COLORS.some(({ color }) => color === value)

  return (
    <div className="flex items-center gap-2">
      {COLORS.map(({ label, color }) => (
        <Hint key={color} text={label}>
          <button
            type="button"
            aria-label={label}
            aria-pressed={color === value}
            style={{ background: color }}
            className={cn(SWATCH, color === value && CHOSEN)}
            onClick={() => onChange(color, false)}
          />
        </Hint>
      ))}
      <Hint text="Another color">
        <label
          style={{ background: isOwn ? value : ANY_COLOR }}
          className={cn(
            SWATCH,
            'has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
            isOwn && CHOSEN,
          )}
        >
          <input
            type="color"
            aria-label="Another color"
            value={value}
            className="size-full cursor-pointer opacity-0"
            onChange={(event) => onChange(event.target.value, true)}
          />
        </label>
      </Hint>
    </div>
  )
}
