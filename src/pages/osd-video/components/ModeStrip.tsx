import type { Ref } from 'react'

import type { ModeSpan } from '@/lib/ardupilot/log/modes'
import { percentOf } from '@/lib/numbers'
import { cn } from '@/lib/utils'
import type { Range } from '@/lib/video/pieces'

import { MODE_COLORS } from './modeColors'

interface ModeStripProps {
  ref?: Ref<HTMLDivElement>
  modes: ModeSpan[]
  duration: number
  /** The rest of the time is dimmed. */
  played: Range
}

/** The colors of the flight modes, under a slider. */
export function ModeStrip({ ref, modes, duration, played }: ModeStripProps) {
  const spans = modes.map(({ kind, from, to }) => (
    <span
      key={from}
      className={cn(
        'absolute inset-y-0 min-w-[3px] border-l border-background bg-current bg-clip-padding first:border-l-0',
        MODE_COLORS[kind],
      )}
      style={{ left: percentOf(from, duration), width: percentOf(to - from, duration) }}
    />
  ))

  return (
    // The middle of the thumb does not reach the ends of the slider.
    <div ref={ref} className="absolute inset-x-1.5 h-1.5 overflow-hidden rounded-full">
      <div className="absolute inset-0 bg-muted opacity-35">{spans}</div>
      <div
        className="absolute inset-0 bg-primary"
        style={{
          clipPath: `inset(0 ${percentOf(duration - played.to, duration)} 0 ${percentOf(played.from, duration)})`,
        }}
      >
        {spans}
      </div>
    </div>
  )
}
