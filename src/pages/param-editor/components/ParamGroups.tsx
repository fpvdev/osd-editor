import { cn } from '@/lib/utils'

import { ALL_GROUPS, type ParamTableState } from '../hooks/useParamTable'

/** On small screens the groups are in the toolbar. */
export function ParamGroups({ table }: { table: ParamTableState }) {
  const groups = [{ id: ALL_GROUPS, count: table.foundCount }, ...table.groups]

  return (
    <nav aria-label="Groups" className="hidden w-44 shrink-0 overflow-y-auto text-sm lg:block">
      <ul>
        {groups.map(({ id, count }) => (
          <li key={id}>
            <button
              type="button"
              aria-current={id === table.group || undefined}
              onClick={() => table.setGroup(id)}
              className={cn(
                'flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset',
                id === table.group ? 'bg-primary/15' : 'hover:bg-muted/50',
              )}
            >
              <span className="truncate">{id === ALL_GROUPS ? 'All groups' : id}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
