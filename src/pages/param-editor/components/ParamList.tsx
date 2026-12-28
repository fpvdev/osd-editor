import { RotateCcwIcon, TriangleAlertIcon } from 'lucide-react'
import type { KeyboardEvent } from 'react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { formatValue, isOutOfRange, meaningOf, type ParamRow } from '@/lib/ardupilot/paramRows'
import { cn } from '@/lib/utils'

import { ValueField } from './ValueField'
import { VirtualList } from './VirtualList'

const ROW_HEIGHT = 48

const COLUMNS =
  'grid grid-cols-[minmax(0,1fr)_10rem] gap-x-3 px-3 @xl:grid-cols-[minmax(0,1fr)_13rem_9rem] @5xl:grid-cols-[minmax(0,1fr)_14rem_11rem_minmax(0,1.6fr)]'

interface ParamListProps {
  rows: ParamRow[]
  selected: string | null
  hasDefaults: boolean
  onSelect: (name: string) => void
  onChange: (name: string, value: number) => void
  onRevert: (name: string) => void
}

const show = (value: number | undefined) => (value === undefined ? '–' : formatValue(value))

/** The value to compare with: before the change, or the default. */
function reference(row: ParamRow) {
  if (row.isChanged) {
    return { label: 'was', value: row.original }
  }

  return row.initial === undefined ? null : { label: 'default', value: row.initial }
}

export function ParamList(props: ParamListProps) {
  const { rows, selected, hasDefaults, onSelect, onChange, onRevert } = props
  const current = rows.findIndex(({ name }) => name === selected)

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]

    if (!step || !(event.target as HTMLElement).dataset.param) {
      return
    }

    event.preventDefault()
    const next = rows[Math.min(rows.length - 1, Math.max(0, current + step))]

    onSelect(next.name)
  }

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border text-sm">
      <div
        className={cn(COLUMNS, 'shrink-0 border-b bg-muted/40 py-2 text-xs text-muted-foreground')}
      >
        <span>Parameter</span>
        <span>Value</span>
        <span className="truncate @max-xl:hidden">{hasDefaults ? 'Default' : 'Before'}</span>
        <span className="@max-5xl:hidden">Description</span>
      </div>
      {rows.length === 0 && (
        <p className="p-6 text-center text-muted-foreground">There are no such parameters.</p>
      )}
      <VirtualList
        items={rows}
        rowHeight={ROW_HEIGHT}
        keyOf={({ name }) => name}
        current={current}
        label="Parameters"
        className="min-h-0 flex-1"
        onKeyDown={handleKeyDown}
      >
        {(row) => {
          const { name, doc, value, isChanged } = row
          const aside = reference(row)
          const meaning = aside?.value === undefined ? undefined : meaningOf(doc, aside.value)

          return (
            <div
              className={cn(
                COLUMNS,
                'h-full items-center border-b',
                name === selected ? 'bg-primary/10' : 'hover:bg-muted/40',
              )}
            >
              <button
                type="button"
                data-param={name}
                ref={(element) => {
                  // The arrow keys move the focus together with the selection.
                  const focused = document.activeElement

                  if (
                    name === selected &&
                    focused instanceof HTMLElement &&
                    focused.dataset.param
                  ) {
                    element?.focus({ preventScroll: true })
                  }
                }}
                aria-current={name === selected || undefined}
                onClick={() => onSelect(name)}
                className="flex h-full min-w-0 cursor-pointer flex-col justify-center rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span
                  className={cn(
                    'flex max-w-full items-center gap-1.5 font-mono text-[0.8125rem]',
                    isChanged && 'text-primary',
                  )}
                >
                  <span className="truncate">{name}</span>
                  {isOutOfRange(doc, value) && (
                    <Hint text="Outside of the usual range">
                      <span className="shrink-0">
                        <TriangleAlertIcon
                          aria-label="Outside of the usual range"
                          className="size-3.5 text-amber-400"
                        />
                      </span>
                    </Hint>
                  )}
                </span>
                <span className="max-w-full truncate text-xs text-muted-foreground">
                  {aside && (isChanged || row.isCustom) && (
                    <span className="text-foreground @xl:hidden">
                      {aside.label} {show(aside.value)}
                      {doc && ' · '}
                    </span>
                  )}
                  {doc?.label}
                </span>
              </button>
              <ValueField
                name={name}
                doc={doc}
                value={value}
                onChange={(next) => onChange(name, next)}
              />
              <div className="flex min-w-0 items-center gap-1 @max-xl:hidden">
                {aside && (
                  <span
                    className={cn(
                      'min-w-0 flex-1 leading-tight',
                      !isChanged && !row.isCustom && 'text-muted-foreground',
                    )}
                    title={meaning}
                  >
                    <span className="block truncate tabular-nums">
                      {isChanged && <span className="text-xs text-muted-foreground">was </span>}
                      {show(aside.value)}
                    </span>
                    {meaning && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {meaning}
                      </span>
                    )}
                  </span>
                )}
                {isChanged && (
                  <Hint text="Revert">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Revert ${name}`}
                      onClick={() => onRevert(name)}
                    >
                      <RotateCcwIcon />
                    </Button>
                  </Hint>
                )}
              </div>
              <span
                title={doc?.text}
                className="line-clamp-2 text-xs text-muted-foreground @max-5xl:hidden"
              >
                {doc?.text}
              </span>
            </div>
          )
        }}
      </VirtualList>
    </div>
  )
}
