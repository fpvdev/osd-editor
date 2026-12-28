import { PlayButton } from '@/components/PlayButton'
import type { ModeSpan } from '@/lib/ardupilot/log/modes'
import { formatTime } from '@/lib/time'

import type { ChosenTime } from '../hooks/useChosenTime'
import type { Playback } from '../hooks/usePlayback'

import { Timeline } from './Timeline'

interface PlaybackBarProps {
  playback: Playback
  duration: number
  modes: ModeSpan[]
  chosenTime: ChosenTime
}

export function PlaybackBar({ playback, duration, modes, chosenTime }: PlaybackBarProps) {
  const { isPlaying, seek, toggle } = playback
  const time = chosenTime.heldTime ?? playback.time

  return (
    <div className="flex items-center gap-4">
      <PlayButton isPlaying={isPlaying} onToggle={toggle} />
      <Timeline
        modes={modes}
        time={time}
        duration={duration}
        chosenTime={chosenTime}
        onSeek={seek}
      />
      <span className="grid shrink-0 text-right text-sm text-muted-foreground tabular-nums *:col-start-1 *:row-start-1">
        {/* The longest time keeps the place, so that the timeline does not move. */}
        <span aria-hidden className="invisible">
          {formatTime(duration, 1)} / {formatTime(duration)}
        </span>
        <span>
          {formatTime(time, 1)} / {formatTime(duration)}
        </span>
      </span>
    </div>
  )
}
