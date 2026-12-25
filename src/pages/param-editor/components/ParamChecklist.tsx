import { useState } from 'react'

import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import type { ParamDocs } from '@/lib/ardupilot/docs'
import { formatValue } from '@/lib/ardupilot/paramRows'

import type { ParamChoice } from '../hooks/useParamChoice'

import { VirtualList } from './VirtualList'

const ROW_HEIGHT = 28
const MAX_ROWS = 12

interface ParamChecklistProps {
  choice: ParamChoice
  docs: ParamDocs | null
  label: string
}

/** Changes of parameters with a checkbox for each of them. */
export function ParamChecklist({ choice, docs, label }: ParamChecklistProps) {
  const { changes, isChosen, choose, picked, skipped } = choice
  const [query, setQuery] = useState('')
  const hasSearch = changes.length > MAX_ROWS
  const words = hasSearch ? query.toLowerCase().split(/\s+/).filter(Boolean) : []

  const shown = changes.filter(({ name, origin = '' }) => {
    const text = `${name} ${origin} ${docs?.get(name)?.label ?? ''}`.toLowerCase()

    return words.every((word) => text.includes(word))
  })

  const count = shown.filter(({ name }) => isChosen(name)).length

  return (
    <>
      {hasSearch && (
        <Input
          type="search"
          aria-label="Search differences"
          placeholder="Search by name or description"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="shrink-0"
        />
      )}
      <div className="flex min-h-24 flex-col overflow-hidden rounded-lg border">
        <label className="flex h-8 shrink-0 items-center justify-between gap-3 border-b bg-muted/40 px-3 text-xs text-muted-foreground">
          {picked.length} of {changes.length} selected
          <Checkbox
            aria-label={query ? 'Select all found' : 'Select all'}
            disabled={shown.length === 0}
            checked={count > 0 && (count === shown.length || 'indeterminate')}
            onCheckedChange={(checked) =>
              choose(
                shown.map(({ name }) => name),
                checked === true,
              )
            }
          />
        </label>
        <div
          className="min-h-0"
          style={{ height: Math.min(MAX_ROWS, changes.length) * ROW_HEIGHT }}
        >
          <VirtualList
            key={query}
            items={shown}
            rowHeight={ROW_HEIGHT}
            keyOf={({ name }) => name}
            label={label}
            className="h-full"
          >
            {({ name, from, to, origin }) => (
              <label
                title={docs?.get(name)?.label}
                className="flex h-full items-center gap-3 px-3 font-mono text-xs hover:bg-muted/40"
              >
                <span className="truncate">
                  {name}
                  {origin && <span className="text-muted-foreground"> from {origin}</span>}
                </span>
                <span className="ml-auto shrink-0 text-muted-foreground">
                  {from === undefined ? '–' : formatValue(from)} →{' '}
                  <span className="text-foreground">{formatValue(to)}</span>
                </span>
                <Checkbox
                  aria-label={name}
                  checked={isChosen(name)}
                  onCheckedChange={(checked) => choose([name], checked === true)}
                />
              </label>
            )}
          </VirtualList>
        </div>
      </div>
      {skipped > 0 && (
        <p className="text-pretty text-muted-foreground">
          {skipped} calibration {skipped === 1 ? 'value is' : 'values are'} not selected, because
          each vehicle has its own.
        </p>
      )}
    </>
  )
}

/** Tells which parameters are skipped because the firmware does not have them. */
export function UnsupportedParams({ names }: { names: string[] }) {
  if (names.length === 0) {
    return null
  }

  return (
    <details className="min-h-5 overflow-y-auto text-muted-foreground">
      <summary className="cursor-pointer">
        {names.length} {names.length === 1 ? 'parameter is' : 'parameters are'} skipped: this
        firmware does not have {names.length === 1 ? 'it' : 'them'}
      </summary>
      <p className="mt-1 font-mono text-xs break-words">{names.join(', ')}</p>
    </details>
  )
}
