import { useRef, type KeyboardEvent, type PointerEvent } from 'react'

import { percentOf } from '@/lib/numbers'
import { formatTime } from '@/lib/time'
import { cn } from '@/lib/utils'

import type { ChosenTime, Edge } from '../hooks/useChosenTime'

import { LONG_STEP, STEP } from './TimeInput'

const ARROWS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
}

/** What can be dragged is wider on the outer side, so that close handles do not cover each other. */
const HANDLES = [
  {
    edge: 'from',
    label: 'Start of the saved time',
    area: '-left-2 -right-1',
    outside: '-ml-3',
    bracket: '-left-[0.75px] rounded-l-[3px] border-l-[1.5px]',
  },
  {
    edge: 'to',
    label: 'End of the saved time',
    area: '-left-1 -right-2',
    outside: 'ml-3',
    bracket: '-right-[0.75px] rounded-r-[3px] border-r-[1.5px]',
  },
] as const

/** Closer than this the playhead is under the line. In pixels. */
const PLAYHEAD_SIZE = 14

interface TrimHandlesProps {
  chosenTime: ChosenTime
  /** Where the playhead is. */
  time: number
  duration: number
  width: number
  /** The second of the video at a place on the screen. */
  timeAt: (clientX: number) => number
}

/** Brackets around the part of the timeline that will be saved. */
export function TrimHandles({ chosenTime, time, duration, width, timeAt }: TrimHandlesProps) {
  const { range, isChosen, drag, release } = chosenTime
  /** How far from the line the handle was taken. */
  const grabbed = useRef<number | null>(null)

  /** There the handle stands outside of the timeline, away from the playhead. */
  const isAtEnd = (edge: Edge) => range[edge] === (edge === 'from' ? 0 : duration)

  const isAtPlayhead = (edge: Edge) =>
    !isAtEnd(edge) && (Math.abs(time - range[edge]) / duration) * width < PLAYHEAD_SIZE

  const start = ({ button, currentTarget, pointerId, clientX }: PointerEvent<HTMLElement>) => {
    if (button === 0) {
      const line = currentTarget.parentElement!.getBoundingClientRect().left

      currentTarget.setPointerCapture(pointerId)
      grabbed.current = timeAt(clientX) - timeAt(line)
    }
  }

  const finish = () => {
    grabbed.current = null
    release()
  }

  const follow = (event: PointerEvent, edge: Edge) => {
    // The page does not always learn that the button was released, for example outside the window.
    if (event.buttons === 0) {
      finish()
    }

    if (grabbed.current !== null) {
      drag(edge, timeAt(event.clientX) - grabbed.current)
    }
  }

  const handleKeyDown = (event: KeyboardEvent, edge: Edge) => {
    const direction = ARROWS[event.key]

    if (direction) {
      event.preventDefault()
      drag(edge, range[edge] + direction * (event.shiftKey ? LONG_STEP : STEP))
    }
  }

  return (
    <div className="pointer-events-none absolute inset-x-1.5 -inset-y-3.5">
      <span
        className="absolute inset-y-3.5 left-0 bg-background/60"
        style={{ width: percentOf(range.from, duration) }}
      />
      <span
        className="absolute inset-y-3.5 right-0 bg-background/60"
        style={{ width: percentOf(duration - range.to, duration) }}
      />
      {HANDLES.map(({ edge, label, area, outside, bracket }) => (
        <div
          key={edge}
          className={cn('absolute inset-y-0 transition-[margin]', isAtEnd(edge) && outside)}
          style={{ left: percentOf(range[edge], duration) }}
        >
          <span
            role="slider"
            data-trim-handle
            tabIndex={0}
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={range[edge]}
            aria-valuetext={formatTime(range[edge], 1)}
            title={`${label}, ${formatTime(range[edge], 1)}`}
            className={cn(
              'peer pointer-events-auto absolute bottom-0 z-20 cursor-ew-resize touch-none outline-none',
              isAtPlayhead(edge) ? 'top-7' : 'top-0',
              area,
            )}
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={start}
            onPointerMove={(event) => follow(event, edge)}
            onLostPointerCapture={finish}
            onKeyDown={(event) => handleKeyDown(event, edge)}
            onKeyUp={release}
            onBlur={release}
          />
          {/* The playhead is over the line and can be dragged from there. */}
          <span
            className={cn(
              'absolute inset-y-1 w-1.25 border-y-[1.5px] transition-[filter,border-color] peer-hover:drop-shadow-[0_0_3px_rgb(255_255_255/0.8)] peer-focus-visible:drop-shadow-[0_0_3px_rgb(255_255_255/0.8)] peer-active:drop-shadow-[0_0_3px_rgb(255_255_255/0.8)]',
              isChosen ? 'border-neutral-100' : 'border-neutral-500 peer-hover:border-neutral-300',
              bracket,
            )}
          />
        </div>
      ))}
    </div>
  )
}
