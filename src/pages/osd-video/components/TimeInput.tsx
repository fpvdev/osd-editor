import { useState, type KeyboardEvent } from 'react'

import { Input } from '@/components/ui/input'
import { formatTime, parseTime } from '@/lib/time'
import { cn } from '@/lib/utils'

const ARROWS: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 }

/** How far an arrow key goes, alone and with Shift. In seconds. */
export const STEP = 0.1
export const LONG_STEP = 1

interface TimeInputProps {
  label: string
  /** Seconds. */
  value: number
  min: number
  max: number
  className?: string
  onChange: (value: number) => void
}

/** Takes minutes and seconds. */
export function TimeInput(props: TimeInputProps) {
  const { label, value, min, max, className, onChange } = props
  const [draft, setDraft] = useState<string | null>(null)

  const readDraft = () => (draft === null ? null : parseTime(draft))

  const finish = (next = readDraft()) => {
    setDraft(null)

    if (next !== null) {
      onChange(Math.min(max, Math.max(min, next)))
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    const direction = ARROWS[event.key]

    if (event.key === 'Enter') {
      finish()
    } else if (direction) {
      event.preventDefault()
      finish((readDraft() ?? value) + direction * (event.shiftKey ? LONG_STEP : STEP))
    }
  }

  return (
    <Input
      aria-label={label}
      title={label}
      autoComplete="off"
      value={draft ?? formatTime(value, 1)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => finish()}
      onKeyDown={handleKeyDown}
      className={cn('tabular-nums', className)}
    />
  )
}
