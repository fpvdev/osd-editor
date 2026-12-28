import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

import { cn } from '@/lib/utils'
import { moveCrop, resizeCrop, type CropHandle } from '@/lib/video/crop'
import { percentRect, type Rect } from '@/lib/video/frame'

const HANDLES: (CropHandle & { cursor: string })[] = [
  { x: 0, y: -1, cursor: 'cursor-ns-resize' },
  { x: 0, y: 1, cursor: 'cursor-ns-resize' },
  { x: -1, y: 0, cursor: 'cursor-ew-resize' },
  { x: 1, y: 0, cursor: 'cursor-ew-resize' },
  { x: -1, y: -1, cursor: 'cursor-nwse-resize' },
  { x: 1, y: 1, cursor: 'cursor-nwse-resize' },
  { x: 1, y: -1, cursor: 'cursor-nesw-resize' },
  { x: -1, y: 1, cursor: 'cursor-nesw-resize' },
]

const KEY_STEP = 0.01

const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
}

const isCorner = ({ x, y }: CropHandle) => x !== 0 && y !== 0

interface Gesture {
  /** Without a handle the whole crop moves. */
  handle: CropHandle | null
  x: number
  y: number
  crop: Rect
}

const CROSS = 'M0 12.5h9m7 0h9M12.5 0v9m0 7v9'

function CropCenter() {
  return (
    <svg
      viewBox="0 0 25 25"
      aria-hidden
      className="pointer-events-none absolute top-1/2 left-1/2 size-[25px] -translate-1/2"
    >
      <path d={CROSS} className="stroke-black/50" strokeWidth={3} />
      <path d={CROSS} className="stroke-white" />
    </svg>
  )
}

function VideoCenter() {
  return (
    <span className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-1/2 rounded-full bg-primary ring-1 ring-black/50" />
  )
}

interface CropStageProps {
  crop: Rect
  /** Width to height in parts of the video, or null when it is free. */
  ratio: number | null
  onChange: (crop: Rect) => void
  /** The whole picture. */
  children: ReactNode
}

/** Lets a part of the picture be chosen. */
export function CropStage({ crop, ratio, onChange, children }: CropStageProps) {
  const stage = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const handles = ratio === null ? HANDLES : HANDLES.filter(isCorner)

  const start = (event: PointerEvent<HTMLElement>, handle: CropHandle | null) => {
    if (event.button !== 0) {
      return
    }

    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { handle, x: event.clientX, y: event.clientY, crop }
  }

  const move = (event: PointerEvent) => {
    if (!gesture.current || !stage.current) {
      return
    }

    const { handle, crop: initial, ...from } = gesture.current
    const { width, height } = stage.current.getBoundingClientRect()
    const x = (event.clientX - from.x) / width
    const y = (event.clientY - from.y) / height

    onChange(handle ? resizeCrop(initial, handle, [x, y], ratio) : moveCrop(initial, x, y))
  }

  const finish = () => {
    gesture.current = null
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    const step = KEYS[event.key]

    if (step) {
      event.preventDefault()
      onChange(moveCrop(crop, ...step))
    }
  }

  return (
    <div
      ref={stage}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      className="relative touch-none select-none"
    >
      {children}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute shadow-[0_0_0_100rem_rgb(0_0_0/0.65)]" style={percentRect(crop)} />
      </div>
      <div
        tabIndex={0}
        role="application"
        aria-label="Part of the video that is kept. Move it with the arrow keys."
        onPointerDown={(event) => start(event, null)}
        onKeyDown={handleKeyDown}
        className="absolute cursor-move border border-white outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        style={percentRect(crop)}
      >
        <CropCenter />
        {handles.map(({ cursor, ...handle }) => (
          <span
            key={`${handle.x} ${handle.y}`}
            onPointerDown={(event) => start(event, handle)}
            className={cn(
              'absolute flex size-7 -translate-1/2 items-center justify-center',
              cursor,
            )}
            style={{ left: `${(handle.x + 1) * 50}%`, top: `${(handle.y + 1) * 50}%` }}
          >
            <span className="size-3 rounded-[3px] border border-black/40 bg-white" />
          </span>
        ))}
      </div>
      <VideoCenter />
    </div>
  )
}
