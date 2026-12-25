import type { ParamChange } from '@/lib/ardupilot/device'

const MAX_LISTED = 200

export function ChangeList({ changes }: { changes: ParamChange[] }) {
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <h3 className="font-medium">
        {changes.length} {changes.length === 1 ? 'change' : 'changes'}
      </h3>
      <ul className="min-h-0 overflow-y-auto rounded-lg border px-3 py-2 font-mono text-xs">
        {changes.slice(0, MAX_LISTED).map(({ name, from, to }) => (
          <li key={name} className="flex justify-between gap-3 py-0.5">
            <span className="truncate">{name}</span>
            <span className="shrink-0 text-muted-foreground">
              {from ?? '–'} → <span className="text-foreground">{to}</span>
            </span>
          </li>
        ))}
        {changes.length > MAX_LISTED && <li>…</li>}
      </ul>
    </div>
  )
}
