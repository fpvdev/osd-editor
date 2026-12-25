import { cn } from '@/lib/utils'

const ROWS = [
  { name: 'BATT_CAPACITY', label: 'Battery capacity', value: '5200', unit: 'mAh', was: '3300' },
  { name: 'SERVO1_MIN', label: 'Minimum PWM', value: '1100', unit: 'PWM' },
  { name: 'THR_MAX', label: 'Maximum Throttle', value: '80', unit: '%', was: '75' },
  { name: 'BATT_MONITOR', label: 'Battery monitoring', value: '4', unit: 'Analog' },
]

/** A part of the parameter list. */
export function ParamsPicture() {
  return (
    <ul className="flex size-full flex-col divide-y rounded-lg border text-xs">
      {ROWS.map(({ name, label, value, unit, was }) => (
        <li key={name} className="flex flex-1 items-center gap-3 px-3">
          <div className="min-w-0 flex-1">
            <p className={cn('truncate font-mono', was && 'text-primary')}>{name}</p>
            <p className="truncate text-muted-foreground">
              {was && <span className="text-foreground">was {was} · </span>}
              {label}
            </p>
          </div>
          <span className="w-14 rounded-md border bg-input/30 px-2 py-1 tabular-nums">{value}</span>
          <span className="w-10 text-muted-foreground">{unit}</span>
        </li>
      ))}
    </ul>
  )
}
