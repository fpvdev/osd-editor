import { NumberField } from '@/components/NumberField'
import { Button } from '@/components/ui/button'

const EARLIER = [-1, -0.1]
const LATER = [0.1, 1]

export const formatShift = (shift: number) => {
  const text = shift.toFixed(1)

  return Number(text) > 0 ? `+${text}` : text.replace(/^-(0\.0)$/, '$1')
}

interface ShiftFieldsProps {
  /** By how many seconds the OSD is later than expected. */
  shift: number
  maxShift: number
  onShift: (shift: number) => void
}

/** Shows the OSD earlier or later. */
export function ShiftFields({ shift, maxShift, onShift }: ShiftFieldsProps) {
  const renderStep = (step: number) => (
    <Button
      key={step}
      variant="outline"
      size="sm"
      aria-label={`Show the OSD ${Math.abs(step)} s ${step < 0 ? 'earlier' : 'later'}`}
      className="tabular-nums"
      onClick={() => onShift(shift + step)}
    >
      {step < 0 ? '−' : '+'}
      {Math.abs(step)} s
    </Button>
  )

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-muted-foreground">OSD earlier</span>
      {EARLIER.map(renderStep)}
      <NumberField
        label="Shift of the OSD in seconds"
        value={shift}
        min={-maxShift}
        max={maxShift}
        isInteger={false}
        format={formatShift}
        className="h-7 w-20 text-center tabular-nums"
        onChange={onShift}
      />
      {LATER.map(renderStep)}
      <span className="ml-1 text-muted-foreground">later</span>
    </div>
  )
}
