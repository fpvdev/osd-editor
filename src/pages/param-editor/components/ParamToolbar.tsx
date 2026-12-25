import { SearchIcon } from 'lucide-react'
import { useRef } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { ALL_GROUPS, type ParamFilter, type ParamTableState } from '../hooks/useParamTable'
import { useSearchKey } from '../hooks/useSearchKey'

export function ParamToolbar({ table }: { table: ParamTableState }) {
  const search = useRef<HTMLInputElement>(null)

  useSearchKey(search)

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-48 flex-1 sm:max-w-md">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={search}
          type="search"
          aria-label="Search parameters"
          placeholder="Search by name or description"
          value={table.query}
          onChange={(event) => table.search(event.target.value)}
          className="pl-8"
        />
      </div>
      <ChoiceSelect
        label="Group"
        options={[
          { id: ALL_GROUPS, label: 'All groups' },
          ...table.groups.map(({ id, count }) => ({ id, label: `${id} (${count})` })),
        ]}
        value={table.group}
        className="lg:hidden"
        onChange={table.setGroup}
      />
      <Tabs value={table.filter} onValueChange={(value) => table.setFilter(value as ParamFilter)}>
        <TabsList aria-label="Filter">
          {table.filters.map(({ id, label, rows }) => (
            <TabsTrigger key={id} value={id} className="gap-1.5 px-2.5">
              {label}
              <span className="text-xs text-muted-foreground tabular-nums">{rows.length}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    </div>
  )
}
