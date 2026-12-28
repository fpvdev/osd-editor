import { useState } from 'react'

import { Input } from '@/components/ui/input'

interface NumberFieldProps {
  id?: string
  label: string
  value: number
  min: number
  max: number
  isInteger?: boolean
  /** How far an arrow key goes. */
  step?: number
  format?: (value: number) => string
  className?: string
  onChange: (value: number) => void
}

const ARROWS: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 }

/** Sums of decimal steps are not exact. */
const round = (value: number) => Number(value.toFixed(6))

/** Applies the number when the field is left, or Enter or an arrow key is pressed. */
export function NumberField(props: NumberFieldProps) {
  const { id, label, value, min, max, isInteger = true, className, onChange } = props
  const { step = isInteger ? 1 : 0.1, format = String } = props
  const [draft, setDraft] = useState<string | null>(null)

  const readDraft = () => {
    const number = Number(draft?.replace(',', '.'))

    return draft?.trim() && Number.isFinite(number) ? number : value
  }

  const finish = (next = readDraft()) => {
    setDraft(null)

    if (next === value) {
      return
    }

    const limited = Math.min(max, Math.max(min, isInteger ? Math.round(next) : next))

    if (limited !== value) {
      onChange(limited)
    }
  }

  return (
    <Input
      id={id}
      aria-label={label}
      inputMode={min < 0 ? undefined : 'decimal'}
      autoComplete="off"
      value={draft ?? format(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => finish()}
      onKeyDown={(event) => {
        const direction = ARROWS[event.key]

        if (direction) {
          event.preventDefault()
          finish(round(readDraft() + direction * step))
        }

        if (event.key === 'Enter') {
          finish()
        }

        if (event.key === 'Escape') {
          setDraft(null)
        }
      }}
      className={className}
    />
  )
}
