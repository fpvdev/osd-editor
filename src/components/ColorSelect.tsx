import type { ReactNode } from 'react'

import { ColorSwatches } from '@/components/ColorSwatches'
import { SliderField } from '@/components/Fields'
import { Hint } from '@/components/Hint'
import { SEGMENT_BUTTON } from '@/components/segments'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ColorSetting } from '@/lib/osd/model'
import { cn } from '@/lib/utils'
import type { Changes } from '@/lib/values'

const SQUARE = { x: 2, y: 2, width: 14, height: 14, rx: 3 }

/** Each part of an element is drawn in its color. */
const ICONS: Record<ColorSetting['part'], ReactNode> = {
  dot: <circle cx={9} cy={9} r={6} fill="currentColor" />,
  frame: (
    <g stroke="currentColor" strokeWidth={1.5}>
      <rect {...SQUARE} />
      <path d="M9 2v14M2 9h14" />
    </g>
  ),
  path: (
    <path
      d="M2.5 14.5c4 0 5-3 4.5-6s2-5.5 4-3.5-1 6 1.5 7 3-2 3-4"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    />
  ),
  home: <path d="M9 1.5 16.5 9H14v7H4V9H1.5Z" fill="currentColor" />,
  background: <rect {...SQUARE} fill="currentColor" />,
}

interface ColorSelectProps {
  setting: ColorSetting
  /** Changes with the same key become one step of the history. */
  onApply: (changes: Changes, mergeKey?: string) => void
}

/** A segment that shows a color and opens the choice of colors. */
export function ColorSelect({ setting, onApply }: ColorSelectProps) {
  const { name, label, part, value, opacity, change } = setting
  const shown = `color-mix(in srgb, ${value} ${opacity?.value ?? 100}%, transparent)`

  return (
    <Popover>
      <Hint text={name}>
        <PopoverTrigger asChild>
          <Button variant="ghost" aria-label={name} className={cn(SEGMENT_BUTTON, 'flex-1')}>
            <svg aria-hidden viewBox="0 0 18 18" fill="none" className="size-4.5">
              <g style={{ color: shown }}>{ICONS[part]}</g>
              {part === 'background' && (
                <rect {...SQUARE} stroke="currentColor" strokeOpacity={0.6} />
              )}
            </svg>
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" className="w-auto gap-3 p-3">
        <p className="font-medium">{label}</p>
        <ColorSwatches
          value={value}
          onChange={(color, isDragged) => onApply(change(color), isDragged ? name : undefined)}
        />
        {opacity && (
          <SliderField
            label={opacity.label}
            value={opacity.value}
            min={opacity.min}
            max={opacity.max}
            step={5}
            format={(percent) => `${percent}%`}
            className="grid-cols-[auto_minmax(0,1fr)_2.5rem]"
            onChange={(percent) => onApply(opacity.change(percent), opacity.name)}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
