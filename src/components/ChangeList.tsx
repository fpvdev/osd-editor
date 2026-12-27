interface ListedChange {
  name: string
  from: number | string | undefined
  to: number | string
}

export function ChangeList({ changes }: { changes: ListedChange[] }) {
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <h3 className="font-medium">
        {changes.length} {changes.length === 1 ? 'change' : 'changes'}
      </h3>
      <ul className="min-h-0 overflow-y-auto rounded-lg border px-3 py-2 font-mono text-xs">
        {changes.map(({ name, from, to }) => (
          <li key={name} className="flex justify-between gap-3 py-0.5">
            <span className="truncate">{name}</span>
            <span className="shrink-0 text-muted-foreground">
              {from ?? '–'} → <span className="text-foreground">{to}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
