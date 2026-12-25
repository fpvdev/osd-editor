import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { cn } from '@/lib/utils'

const EXTRA_ROWS = 6

interface VirtualListProps<Item> {
  items: Item[]
  rowHeight: number
  keyOf: (item: Item) => string
  /** Keeps this row on the screen when it changes. */
  current?: number
  label: string
  className?: string
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void
  children: (item: Item) => ReactNode
}

/** Draws only the rows that are on the screen. All of them have the same height. */
export function VirtualList<Item>(props: VirtualListProps<Item>) {
  const { items, rowHeight, keyOf, current, label, className, onKeyDown, children } = props
  const scroller = useRef<HTMLDivElement>(null)
  const [top, setTop] = useState(0)
  const [height, setHeight] = useState(0)

  useLayoutEffect(() => {
    const element = scroller.current!
    const measure = () => setHeight(element.clientHeight)

    measure()
    const observer = new ResizeObserver(measure)

    observer.observe(element)

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const element = scroller.current

    if (!element || current === undefined || current < 0) {
      return
    }

    const start = current * rowHeight

    if (start < element.scrollTop) {
      element.scrollTop = start
    } else if (start + rowHeight > element.scrollTop + element.clientHeight) {
      element.scrollTop = start + rowHeight - element.clientHeight
    }
  }, [current, rowHeight])

  const first = Math.max(0, Math.floor(top / rowHeight) - EXTRA_ROWS)
  const last = Math.ceil((top + height) / rowHeight) + EXTRA_ROWS

  return (
    <div
      ref={scroller}
      onScroll={(event) => setTop(event.currentTarget.scrollTop)}
      onKeyDown={onKeyDown}
      className={cn('overflow-y-auto', className)}
    >
      <ul aria-label={label} className="relative" style={{ height: items.length * rowHeight }}>
        {items.slice(first, last).map((item, index) => (
          <li
            key={keyOf(item)}
            className="absolute inset-x-0"
            style={{ top: (first + index) * rowHeight, height: rowHeight }}
          >
            {children(item)}
          </li>
        ))}
      </ul>
    </div>
  )
}
