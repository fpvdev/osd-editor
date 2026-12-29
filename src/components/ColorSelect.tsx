import type { ReactNode } from 'react'

import { ColorSwatches } from '@/components/ColorSwatches'
import { SliderField } from '@/components/Fields'
import { Hint } from '@/components/Hint'
import { SEGMENT_BUTTON } from '@/components/segments'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ColorSetting, PartSetting } from '@/lib/osd/model'
import { cn } from '@/lib/utils'
import type { Changes } from '@/lib/values'

const SQUARE = { x: 2, y: 2, width: 14, height: 14, rx: 3 }

/** Each part of an element is drawn in its color. */
const ICONS: Record<PartSetting['part'], ReactNode> = {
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
  waypoint: (
    <path
      d="M9 1.5A5.5 5.5 0 0 0 3.5 7C3.5 11 9 16.5 9 16.5S14.5 11 14.5 7A5.5 5.5 0 0 0 9 1.5ZM9 5a2 2 0 1 1 0 4a2 2 0 0 1 0-4Z"
      fill="currentColor"
      fillRule="evenodd"
    />
  ),
  background: <rect {...SQUARE} fill="currentColor" />,
  map: (
    <path
      d="m2 4.5 4.7-2 4.6 2 4.7-2v11l-4.7 2-4.6-2-4.7 2ZM6.7 2.5v11M11.3 4.5v11"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
    />
  ),
  needle: (
    <g stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <path d="M4 14a7 7 0 1 1 10 0" />
      <path d="M9 9.5 11.5 6" />
    </g>
  ),
  ticks: (
    <path
      d="M9 1.5V5M1.5 9H5M13 9h3.5M3.7 3.7l2.4 2.4M14.3 3.7l-2.4 2.4"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
    />
  ),
  wings: (
    <path
      d="M1.5 8H6l3 3.5L12 8h4.5"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  sky: <path d="M2 8.5a7 7 0 0 1 14 0Z" fill="currentColor" />,
  ground: <path d="M2 9.5a7 7 0 0 0 14 0Z" fill="currentColor" />,
  outline: <circle cx={9} cy={9} r={6.5} stroke="currentColor" strokeWidth={2.5} />,
}

/** They would not be seen with a low opacity. */
const FAINT_PARTS: PartSetting['part'][] = ['path', 'map', 'outline']

interface ColorSelectProps {
  setting: ColorSetting | PartSetting
  /** Changes with the same key become one step of the history. */
  onApply: (changes: Changes, mergeKey?: string) => void
}

/** A segment that shows the look of a part and opens its settings. */
export function ColorSelect({ setting, onApply }: ColorSelectProps) {
  const { name, label, part, opacity, width, isDisabled } = setting
  const color = 'value' in setting ? setting : null
  const shown = `color-mix(in srgb, ${color?.value ?? 'currentColor'} ${opacity?.value ?? 100}%, transparent)`

  const sliders = [
    { slider: opacity, step: 5, unit: '%' },
    { slider: width, step: 1, unit: ' px' },
  ]

  return (
    <Popover>
      <Hint text={name}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            aria-label={name}
            disabled={isDisabled}
            className={cn(SEGMENT_BUTTON, 'flex-1')}
          >
            <svg aria-hidden viewBox="0 0 18 18" fill="none" className="size-4.5">
              {FAINT_PARTS.includes(part) && <g opacity={0.3}>{ICONS[part]}</g>}
              <g style={{ color: shown }}>{ICONS[part]}</g>
              {part === 'background' && (
                <rect {...SQUARE} stroke="currentColor" strokeOpacity={0.6} />
              )}
            </svg>
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" className="w-auto min-w-56 gap-3 p-3">
        <p className="font-medium">{label}</p>
        {color && (
          <ColorSwatches
            value={color.value}
            onChange={(next, isDragged) =>
              onApply(color.change(next), isDragged ? name : undefined)
            }
          />
        )}
        {sliders.map(
          ({ slider, step, unit }) =>
            slider && (
              <SliderField
                key={slider.name}
                label={slider.label}
                value={slider.value}
                min={slider.min}
                max={slider.max}
                step={step}
                format={(next) => `${next}${unit}`}
                className="grid-cols-[3.5rem_minmax(0,1fr)_2.5rem]"
                onChange={(next) => onApply(slider.change(next), slider.name)}
              />
            ),
        )}
      </PopoverContent>
    </Popover>
  )
}
