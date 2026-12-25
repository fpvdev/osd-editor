import { useState } from 'react'

import { Input } from '@/components/ui/input'

interface NumberFieldProps {
  id?: string
  label: string
  value: number
  min: number
  max: number
  isInteger?: boolean
  format?: (value: number) => string
  className?: string
  onChange: (value: number) => void
}

/** Applies the number when the field is left or Enter is pressed. */
export function NumberField(props: NumberFieldProps) {
  const { id, label, value, min, max, isInteger = true, className, onChange } = props
  const { format = String } = props
  const [draft, setDraft] = useState<string | null>(null)

  const finish = () => {
    const next = Number(draft?.replace(',', '.'))

    setDraft(null)

    if (!draft?.trim() || !Number.isFinite(next)) {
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
      onBlur={finish}
      onKeyDown={(event) => {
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
