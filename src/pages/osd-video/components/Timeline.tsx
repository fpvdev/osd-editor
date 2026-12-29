import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { Slider } from '@/components/ui/slider'
import type { ModeSpan } from '@/lib/log/modes'
import { percentOf } from '@/lib/numbers'
import { formatTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import type { Range } from '@/lib/video/pieces'

import type { ChosenTime } from '../hooks/useChosenTime'

import { ModeStrip } from './ModeStrip'
import { TrimHandles } from './TrimHandles'
import { MODE_COLORS } from './modeColors'

const STEP = 0.01
/** The OSD shows a new mode with its next frame. */
const SHOWN_AFTER = 0.1

/** Shorter modes have only a color. In seconds. */
const MIN_NAMED = 3

/** Pixels that a letter and the space after a name take. */
const LETTER = 7
const GAP = 6

/** Pixels that a handle of the chosen time takes before a name. */
const HANDLE_WIDTH = 5
/** Pixels around a handle of the chosen time where a name does not fit. */
const HANDLE_GAP = 4

const nameWidth = ({ name }: ModeSpan) => name.length * LETTER + GAP

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const observer = new ResizeObserver(([{ contentRect }]) => setWidth(contentRect.width))

    observer.observe(ref.current!)

    return () => observer.disconnect()
  }, [])

  return { ref, width }
}

/**
 * Finds which names fit at the beginning of their modes and are not at the handles. The modes that
 * took the least time go first, as they tell the most.
 */
function fittingNames(modes: ModeSpan[], width: number, duration: number, range: Range) {
  const totals = new Map<string, number>()
  const placeOf = (time: number) => (time / duration) * width

  // At the ends the handles stand outside of the timeline.
  const handles = [range.from, range.to].filter((time) => time > 0 && time < duration).map(placeOf)

  const placeName = (mode: ModeSpan) => {
    const start = placeOf(mode.from)
    const hasHandle = handles.some((place) => place > start - HANDLE_WIDTH && place <= start + 1)
    const offset = hasHandle ? HANDLE_WIDTH : 0
    const left = start + offset

    return { mode, offset, left, right: left + nameWidth(mode) }
  }

  type PlacedName = ReturnType<typeof placeName>

  const isAtHandle = ({ left, right }: PlacedName) =>
    handles.some((place) => place > left - HANDLE_GAP && place < right + HANDLE_GAP - GAP)

  for (const { name, from, to } of modes) {
    totals.set(name, (totals.get(name) ?? 0) + to - from)
  }

  const ordered = modes.toSorted(
    (a, b) => totals.get(a.name)! - totals.get(b.name)! || b.to - b.from - (a.to - a.from),
  )

  return ordered.map(placeName).reduce<PlacedName[]>((fitting, name) => {
    const isFree = fitting.every((other) => name.left >= other.right || other.left >= name.right)
    const isFitting = isFree && name.right <= width && !isAtHandle(name)

    return isFitting ? [...fitting, name] : fitting
  }, [])
}

interface TimelineProps {
  /** In seconds of the video. */
  modes: ModeSpan[]
  time: number
  duration: number
  chosenTime: ChosenTime
  onSeek: (time: number) => void
}

/** A slider with the colors of the flight modes. */
export function Timeline({ modes, time, duration, chosenTime, onSeek }: TimelineProps) {
  const { range } = chosenTime
  const played = { from: range.from, to: Math.min(range.to, Math.max(range.from, time)) }
  const { ref, width } = useWidth()

  const timeAt = (clientX: number) =>
    ((clientX - ref.current!.getBoundingClientRect().left) / width) * duration

  const isShown = ({ from, to }: ModeSpan) => time >= from && time < to

  const brightnessOf = (mode: ModeSpan) => {
    if (mode.from < range.from || mode.from >= range.to) {
      return 'opacity-30'
    }

    return isShown(mode) ? 'opacity-100' : 'opacity-60'
  }

  const showTitle = ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const pointed = timeAt(clientX)
    const mode = modes.find(({ from, to }) => pointed >= from && pointed < to)

    currentTarget.title = mode ? `${mode.name} from ${formatTime(mode.from, 1)}` : ''
  }

  // Neighbors are on different sides of the slider.
  const named = modes.filter(({ from, to }) => to - from >= MIN_NAMED)

  const rows = [
    { place: 'bottom-full', modes: named.filter((_, i) => i % 2 === 0) },
    { place: 'top-full', modes: named.filter((_, i) => i % 2 === 1) },
  ]

  return (
    <div className="relative isolate flex-1" onPointerMove={showTitle}>
      <div className="relative flex h-3 items-center">
        <ModeStrip ref={ref} modes={modes} duration={duration} played={played} />
        {/* Clicks above and below the strip count too. */}
        <Slider
          aria-label="Time of the video"
          className="absolute -inset-y-4 z-10 **:data-[slot=slider-range]:bg-transparent **:data-[slot=slider-track]:bg-transparent **:data-[slot=slider-thumb]:border-background **:data-[slot=slider-thumb]:ring-white/30"
          value={[time]}
          max={duration}
          step={STEP}
          onValueChange={([next]) => onSeek(next)}
        />
      </div>
      {rows.map((row) => (
        <div
          key={row.place}
          className={cn('pointer-events-none absolute inset-x-1.5 h-3', row.place)}
        >
          {fittingNames(row.modes, width, duration, range).map(({ mode, offset }) => (
            <button
              key={mode.from}
              type="button"
              aria-label={`Go to ${mode.name} at ${formatTime(mode.from, 1)}`}
              className={cn(
                'pointer-events-auto absolute rounded-sm text-[10px] leading-3 transition-[margin] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-1 focus-visible:outline-ring',
                MODE_COLORS[mode.kind],
                brightnessOf(mode),
              )}
              style={{ left: percentOf(mode.from, duration), marginLeft: offset }}
              onClick={() => onSeek(mode.from > 0 ? mode.from + SHOWN_AFTER : 0)}
            >
              {mode.name}
            </button>
          ))}
        </div>
      ))}
      <TrimHandles
        chosenTime={chosenTime}
        time={time}
        duration={duration}
        width={width}
        timeAt={timeAt}
      />
    </div>
  )
}
