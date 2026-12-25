import { useDeferredValue, useMemo, useState } from 'react'

import type { ParamDocs } from '@/lib/ardupilot/docs'
import {
  createRows,
  groupOf,
  groupRows,
  searchRows,
  type ParamRow,
} from '@/lib/ardupilot/paramRows'
import type { Params } from '@/lib/ardupilot/params'

export const ALL_GROUPS = 'all'

export type ParamFilter = 'all' | 'changed' | 'custom'

interface ParamTableOptions {
  base: Params
  params: Params
  defaults: Params | undefined
  docs: ParamDocs | null
}

function filterRows(rows: ParamRow[], hasDefaults: boolean) {
  const filters: { id: ParamFilter; label: string; rows: ParamRow[] }[] = [
    { id: 'all', label: 'All', rows },
    { id: 'changed', label: 'Changed', rows: rows.filter((row) => row.isChanged) },
  ]

  if (hasDefaults) {
    filters.push({ id: 'custom', label: 'Not default', rows: rows.filter((row) => row.isCustom) })
  }

  return filters
}

/** The filter, the search and the group that choose the rows of the parameter list. */
export function useParamTable({ base, params, defaults, docs }: ParamTableOptions) {
  const [filter, setFilter] = useState<ParamFilter>('all')
  const [group, setGroup] = useState(ALL_GROUPS)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const hasDefaults = defaults !== undefined

  const rows = useMemo(
    () => createRows({ base, params, defaults, docs }),
    [base, params, defaults, docs],
  )

  const filters = useMemo(() => filterRows(rows, hasDefaults), [rows, hasDefaults])
  const filtered = filters.find(({ id }) => id === filter)?.rows ?? rows
  const found = useMemo(() => searchRows(filtered, deferredQuery), [filtered, deferredQuery])
  const groups = useMemo(() => groupRows(found), [found])

  const shown = useMemo(
    () => (group === ALL_GROUPS ? found : found.filter((row) => groupOf(row.name) === group)),
    [found, group],
  )

  const search = (next: string) => {
    setQuery(next)
    setGroup(ALL_GROUPS)
  }

  const showChanged = () => {
    setFilter('changed')
    search('')
  }

  return {
    rows,
    shown,
    /** Changes when the list shows other rows and has to start from the top. */
    viewKey: `${filter} ${group} ${deferredQuery}`,
    filters,
    filter,
    setFilter,
    groups,
    foundCount: found.length,
    group,
    setGroup,
    query,
    search,
    showChanged,
  }
}

export type ParamTableState = ReturnType<typeof useParamTable>
