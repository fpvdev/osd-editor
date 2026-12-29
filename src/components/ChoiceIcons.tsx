import { CircleIcon, Navigation2Icon, SquareIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Hint } from '@/components/Hint'
import { SEGMENT_BUTTON, SEGMENTS } from '@/components/segments'
import { Button } from '@/components/ui/button'
import type { IconSetting, OptionIcon } from '@/lib/osd/model'
import { cn } from '@/lib/utils'
import { SHAPES, type AircraftId } from '@/lib/video/custom/paintMarks'

/** The same shape as in the video. */
const AircraftIcon = ({ id }: { id: AircraftId }) => (
  <svg aria-hidden viewBox="-20 -20 40 40" fill="currentColor" className="size-5">
    <path d={SHAPES[id]} />
  </svg>
)

const ICONS: Record<OptionIcon, ReactNode> = {
  dot: <AircraftIcon id="dot" />,
  plane: <AircraftIcon id="plane" />,
  quad: <AircraftIcon id="quad" />,
  round: <CircleIcon />,
  square: <SquareIcon />,
  north: 'N',
  heading: <Navigation2Icon />,
}

interface ChoiceIconsProps {
  setting: IconSetting
  onChange: (value: string) => void
}

/** Shows all options side by side. */
export const ChoiceIcons = ({ setting, onChange }: ChoiceIconsProps) => (
  <div role="group" aria-label={setting.label} className={SEGMENTS}>
    {setting.options.map(({ id, label, icon }) => (
      <Hint key={id} text={label}>
        <Button
          variant="ghost"
          aria-label={label}
          aria-pressed={id === setting.value}
          className={cn(
            SEGMENT_BUTTON,
            'flex-1 font-semibold aria-pressed:bg-muted aria-pressed:text-foreground',
          )}
          onClick={() => onChange(id)}
        >
          {ICONS[icon]}
        </Button>
      </Hint>
    ))}
  </div>
)
