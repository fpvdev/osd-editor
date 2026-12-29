import {
  Fragment,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'

import { ElementMenu } from '@/components/ElementMenu'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import type { Elements } from '@/hooks/useElements'
import { INSIDE } from '@/hooks/useOutsideClick'
import { PICTURE, type Area, type Display } from '@/lib/osd/display'
import type { Measure } from '@/lib/osd/layout'
import { cn, IS_MAC } from '@/lib/utils'

/** HDZero spreads texts of 30 columns over 50. */
const STRETCH = 50 / 30

/** How far from the corner of an element it can be resized, in pixels of the page. */
const HANDLE_REACH = { mouse: 10, touch: 22 }

interface Point {
  x: number
  y: number
}

type Gesture =
  | { kind: 'move'; start: Point; hit: string; hasMoved: boolean }
  | { kind: 'resize'; id: string; area: Area }
  | { kind: 'select'; start: Point; end: Point; initial: Set<string> }

const boxStyle = ({ left, top, cellWidth, cellHeight }: Display, area: Area) => ({
  left: `${((left + area.x * cellWidth) / PICTURE.width) * 100}%`,
  top: `${((top + area.y * cellHeight) / PICTURE.height) * 100}%`,
  width: `${((area.columns * cellWidth) / PICTURE.width) * 100}%`,
  height: `${((area.rows * cellHeight) / PICTURE.height) * 100}%`,
})

/** The part of an area that is on the display. */
function seenPart({ columns, rows }: Display, area: Area): Area {
  const x = Math.max(0, area.x)
  const y = Math.max(0, area.y)

  return {
    x,
    y,
    columns: Math.min(columns, area.x + area.columns) - x,
    rows: Math.min(rows, area.y + area.rows) - y,
  }
}

interface GuidesProps {
  display: Display
  hasGrid: boolean
  hasCenter: boolean
}

/** Shows the cells where characters can be, and the center, which can be inside of a cell. */
function Guides({ display, hasGrid, hasCenter }: GuidesProps) {
  const { columns, visible, isStretched } = display
  const area = isStretched ? { ...visible, columns } : visible
  const inner = (count: number) => Array.from({ length: count - 1 }, (_, i) => i + 1)

  const lines = [
    ...inner(area.columns).map((x) => `M${x} 0V${area.rows}`),
    ...inner(area.rows).map((y) => `M0 ${y}H${area.columns}`),
    `M0 0H${area.columns}V${area.rows}H0Z`,
  ]

  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${area.columns} ${area.rows}`}
      preserveAspectRatio="none"
      fill="none"
      className="absolute overflow-visible"
      style={boxStyle(display, area)}
    >
      {hasGrid && (
        <path
          d={lines.join('')}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          className="stroke-white/25"
        />
      )}
      {hasCenter && (
        <path
          d={`M${area.columns / 2} 0V${area.rows}M0 ${area.rows / 2}H${area.columns}`}
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
          className="stroke-white/60"
        />
      )}
    </svg>
  )
}

interface ScreenStageProps {
  display: Display
  hasGrid: boolean
  hasCenter: boolean
  /** Names of the elements. */
  labels: Record<string, string>
  elements: Elements
  children: ReactNode
}

/** Lets the elements be selected and dragged over the picture. */
export function ScreenStage(props: ScreenStageProps) {
  const { display, hasGrid, hasCenter, labels, elements, children } = props
  const { shownMeasures: measures, selection, select } = elements
  const gesture = useRef<Gesture | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [isOverHandle, setIsOverHandle] = useState(false)
  const [frame, setFrame] = useState<Area | null>(null)

  /** In cells of the display, with fractions. */
  const pointOf = (event: MouseEvent<HTMLElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - bounds.left) / bounds.width) * PICTURE.width
    const y = ((event.clientY - bounds.top) / bounds.height) * PICTURE.height

    return {
      x: (x - display.left) / display.cellWidth,
      y: (y - display.top) / display.cellHeight,
    }
  }

  /** The smallest element is on top, so that the horizon does not cover the others. */
  const elementAt = ({ x, y }: Point) => {
    let found: { id: string; size: number } | null = null

    for (const [id, { shown }] of measures) {
      if (!shown) {
        continue
      }

      const isInside =
        x >= shown.x && x < shown.x + shown.columns && y >= shown.y && y < shown.y + shown.rows

      const size = shown.columns * shown.rows

      if (isInside && (!found || size < found.size)) {
        found = { id, size }
      }
    }

    return found?.id ?? null
  }

  /** Finds the selected element whose lower right corner is there. */
  const resizedAt = (event: PointerEvent<HTMLElement>) => {
    const { x, y } = pointOf(event)
    const pixel = PICTURE.width / event.currentTarget.clientWidth
    const reach = HANDLE_REACH[event.pointerType === 'mouse' ? 'mouse' : 'touch'] * pixel

    const isNear = ({ shown }: Measure) =>
      shown !== null &&
      Math.abs(x - shown.x - shown.columns) * display.cellWidth < reach &&
      Math.abs(y - shown.y - shown.rows) * display.cellHeight < reach

    const found = [...measures].find(
      ([id, measure]) => selection.has(id) && elements.canResize(id) && isNear(measure),
    )

    return found ? { id: found[0], area: found[1].shown! } : null
  }

  const start = (event: PointerEvent<HTMLElement>) => {
    const isMenuClick = IS_MAC && event.ctrlKey

    if (event.button !== 0 || isMenuClick) {
      return
    }

    // The browser focuses the screen itself, but what was typed has to be applied before that.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    const resized = resizedAt(event)

    if (resized) {
      gesture.current = { kind: 'resize', ...resized }

      return
    }

    const point = pointOf(event)
    const hit = elementAt(point)
    const isAdding = event.shiftKey || event.metaKey || event.ctrlKey

    if (!hit) {
      const initial = isAdding ? selection : new Set<string>()

      gesture.current = { kind: 'select', start: point, end: point, initial }
      select(initial)

      return
    }

    if (isAdding) {
      const next = new Set(selection)

      if (!next.delete(hit)) {
        next.add(hit)
      }

      select(next)

      return
    }

    if (!selection.has(hit)) {
      select(new Set([hit]))
    }

    gesture.current = { kind: 'move', start: point, hit, hasMoved: false }
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const point = pointOf(event)
    const current = gesture.current

    if (!current) {
      setHovered(event.pointerType === 'mouse' ? elementAt(point) : null)
      setIsOverHandle(resizedAt(event) !== null)

      return
    }

    if (current.kind === 'resize') {
      const width = (point.x - current.area.x) * display.cellWidth
      const height = (point.y - current.area.y) * display.cellHeight

      elements.resize(current.id, Math.round(Math.max(width, height) / display.cellHeight))

      return
    }

    if (current.kind === 'move') {
      const scale = display.isStretched ? STRETCH : 1
      const stepX = Math.round((point.x - current.start.x) / scale)
      const stepY = Math.round(point.y - current.start.y)

      if (stepX || stepY) {
        current.hasMoved = true
      }

      if (current.hasMoved) {
        elements.drag([stepX, stepY])
      }

      return
    }

    const x = Math.min(current.start.x, point.x)
    const y = Math.min(current.start.y, point.y)

    const area = {
      x,
      y,
      columns: Math.abs(current.start.x - point.x),
      rows: Math.abs(current.start.y - point.y),
    }

    setFrame(area)

    const touched = [...measures].filter(
      ([, { shown }]) =>
        shown &&
        shown.x < area.x + area.columns &&
        shown.x + shown.columns > area.x &&
        shown.y < area.y + area.rows &&
        shown.y + shown.rows > area.y,
    )

    select(new Set([...current.initial, ...touched.map(([id]) => id)]))
  }

  const finish = () => {
    const current = gesture.current

    gesture.current = null
    setFrame(null)

    if (current?.kind === 'resize') {
      elements.drop()
    }

    if (current?.kind !== 'move') {
      return
    }

    if (current.hasMoved) {
      elements.drop()
    } else if (selection.size > 1) {
      select(new Set([current.hit]))
    }
  }

  const cancel = () => {
    gesture.current = null
    setFrame(null)
    elements.cancelDrag()
  }

  /** A long touch or a key opens the menu for what is already selected. */
  const selectForMenu = (event: MouseEvent<HTMLElement>) => {
    if (event.button !== 2 && !event.ctrlKey) {
      return
    }

    const hit = elementAt(pointOf(event))

    if (!hit) {
      select(new Set())
    } else if (!selection.has(hit)) {
      select(new Set([hit]))
    }
  }

  const isOverElement = hovered !== null && measures.has(hovered)

  return (
    <ContextMenu modal={false} onOpenChange={(isOpen) => isOpen && cancel()}>
      <ContextMenuTrigger asChild>
        <div
          {...INSIDE}
          tabIndex={0}
          role="application"
          aria-label="OSD screen. Drag the elements or move the selected ones with the arrow keys."
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={cancel}
          onPointerLeave={() => setHovered(null)}
          onContextMenu={selectForMenu}
          className={cn(
            'relative aspect-video w-full touch-none rounded-lg outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50',
            isOverElement && 'cursor-move',
            isOverHandle && 'cursor-nwse-resize',
          )}
        >
          {children}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
            <Guides display={display} hasGrid={hasGrid} hasCenter={hasCenter} />
            {[...measures].map(([id, { shown, isEmpty, overlaps }]) => {
              const isSelected = selection.has(id)
              const isNamed = id === hovered || (isSelected && selection.size === 1)

              if (!shown || (!isNamed && !isSelected && !isEmpty && overlaps.size === 0)) {
                return null
              }

              const seen = seenPart(display, shown)

              return (
                <Fragment key={id}>
                  <div
                    className={cn(
                      'absolute rounded-[3px] border',
                      isSelected && 'border-primary',
                      // Custom elements have colors that a tint would change.
                      isSelected && !elements.canResize(id) && 'bg-primary/10',
                      !isSelected && overlaps.size > 0 && 'border-dashed border-destructive',
                      !isSelected && overlaps.size === 0 && 'border-white/70',
                      isEmpty && 'border-dashed',
                    )}
                    style={boxStyle(display, shown)}
                  >
                    {isSelected && elements.canResize(id) && (
                      <span className="absolute -right-1 -bottom-1 size-2 rounded-[2px] border border-primary bg-white" />
                    )}
                  </div>
                  {isNamed && (
                    <div className="absolute" style={boxStyle(display, seen)}>
                      <span
                        className={cn(
                          'absolute rounded bg-black/75 px-1.5 py-0.5 text-xs whitespace-nowrap text-white',
                          seen.y < 2 ? 'top-full mt-1' : 'bottom-full mb-1',
                          seen.x > display.columns / 2 ? 'right-0' : 'left-0',
                        )}
                      >
                        {labels[id]}
                      </span>
                    </div>
                  )}
                </Fragment>
              )
            })}
            {frame && (
              <div
                className="absolute border border-primary bg-primary/10"
                style={boxStyle(display, frame)}
              />
            )}
          </div>
        </div>
      </ContextMenuTrigger>
      <ElementMenu elements={elements} />
    </ContextMenu>
  )
}
