interface ProgressLineProps {
  label: string
  /** From 0 to 1, or null when it is unknown. */
  value: number | null
}

export function ProgressLine({ label, value }: ProgressLineProps) {
  const percent = value === null ? undefined : Math.round(value * 100)

  return (
    <div className="space-y-2 text-sm">
      <p className="flex justify-between gap-3">
        <span>{label}…</span>
        {percent !== undefined && (
          <span className="text-muted-foreground tabular-nums">{percent}%</span>
        )}
      </p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={
            percent === undefined ? 'h-full w-1/3 animate-pulse bg-primary' : 'h-full bg-primary'
          }
          style={percent === undefined ? undefined : { width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
