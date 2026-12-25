import { useState } from 'react'
import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignEndHorizontalIcon,
  AlignEndVerticalIcon,
  AlignStartHorizontalIcon,
  AlignStartVerticalIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  SearchIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { NumberField } from '@/components/number-field'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import type { ElementId } from '@/lib/ardupilot/draw'
import { ELEMENT_GROUPS, ELEMENT_LABELS } from '@/lib/ardupilot/labels'
import {
  MAX_COLUMN,
  MAX_ROW,
  type Axis,
  type Edge,
  type Measure,
  type Measures,
} from '@/lib/ardupilot/layout'
import { elementOf, type Params } from '@/lib/ardupilot/params'
import { cn } from '@/lib/utils'

const ALIGNMENTS = [
  { label: 'Align left', icon: AlignStartVerticalIcon, axis: 'x', edge: 'start' },
  { label: 'Center horizontally', icon: AlignCenterVerticalIcon, axis: 'x', edge: 'center' },
  { label: 'Align right', icon: AlignEndVerticalIcon, axis: 'x', edge: 'end' },
  { label: 'Align top', icon: AlignStartHorizontalIcon, axis: 'y', edge: 'start' },
  { label: 'Center vertically', icon: AlignCenterHorizontalIcon, axis: 'y', edge: 'center' },
  { label: 'Align bottom', icon: AlignEndHorizontalIcon, axis: 'y', edge: 'end' },
] as const

const ARROWS = [
  { label: 'Move left', icon: ArrowLeftIcon, step: [-1, 0] },
  { label: 'Move right', icon: ArrowRightIcon, step: [1, 0] },
  { label: 'Move up', icon: ArrowUpIcon, step: [0, -1] },
  { label: 'Move down', icon: ArrowDownIcon, step: [0, 1] },
] as const

function problemOf({ isCut, overlaps }: Measure) {
  const problems = [
    isCut && 'Does not fit the screen of the goggles',
    overlaps.size > 0 &&
      `Overlaps with ${[...overlaps].map((id) => ELEMENT_LABELS[id].toLowerCase()).join(', ')}`,
  ]
  return problems.filter(Boolean).join('. ')
}

interface ElementPanelProps {
  params: Params
  screen: number
  elements: ElementId[]
  measures: Measures
  selection: Set<ElementId>
  onSelect: (selection: Set<ElementId>) => void
  onToggle: (ids: ElementId[], isEnabled: boolean) => void
  onNudge: (step: [number, number]) => void
  onAlign: (axis: Axis, edge: Edge) => void
  onPlace: (id: ElementId, axis: 'X' | 'Y', value: number) => void
}

export function ElementPanel(props: ElementPanelProps) {
  const { params, screen, elements, measures, selection } = props
  const { onSelect, onToggle, onNudge, onAlign, onPlace } = props
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()

  const selected = elements.filter((id) => selection.has(id))
  const single = selected.length === 1 ? elementOf(params, screen, selected[0]) : null
  const problem = single && measures.has(selected[0]) && problemOf(measures.get(selected[0])!)
  const groups = ELEMENT_GROUPS.map(({ label, ids }) => ({
    label,
    ids: ids.filter(
      (id) => elements.includes(id) && `${ELEMENT_LABELS[id]} ${id}`.toLowerCase().includes(search),
    ),
  })).filter(({ ids }) => ids.length > 0)

  return (
    <div className="flex min-h-0 flex-col gap-3 text-sm">
      <div className="min-h-35 shrink-0 space-y-2 rounded-lg border p-3">
        {selected.length === 0 ? (
          <p className="text-pretty text-muted-foreground">
            Drag an element on the screen. Hold Shift or draw a frame to select several.
          </p>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-medium">
                  {single ? ELEMENT_LABELS[selected[0]] : `${selected.length} elements`}
                </h2>
                {single && (
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    OSD{screen}_{single.id}
                  </p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => onToggle(selected, false)}>
                Hide
              </Button>
            </div>
            <div className="flex items-center gap-2">
              {single &&
                (['X', 'Y'] as const).map((axis) => (
                  <label key={axis} className="flex items-center gap-1.5 text-muted-foreground">
                    {axis}
                    <NumberField
                      label={axis === 'X' ? 'Column' : 'Row'}
                      value={axis === 'X' ? single.x : single.y}
                      min={0}
                      max={axis === 'X' ? MAX_COLUMN : MAX_ROW}
                      className="h-7 w-11 px-1.5 text-center text-foreground tabular-nums"
                      onChange={(value) => onPlace(selected[0], axis, value)}
                    />
                  </label>
                ))}
              <div className="ml-auto flex">
                {ARROWS.map(({ label, icon: Icon, step }) => (
                  <Button
                    key={label}
                    variant="ghost"
                    size="icon-sm"
                    aria-label={label}
                    title={label}
                    onClick={() => onNudge([step[0], step[1]])}
                  >
                    <Icon />
                  </Button>
                ))}
              </div>
            </div>
            <div
              role="group"
              aria-label={single ? 'Align with the screen' : 'Align with each other'}
              className="-mx-1 flex justify-between"
            >
              {ALIGNMENTS.map(({ label, icon: Icon, axis, edge }) => (
                <Button
                  key={label}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={label}
                  title={`${label} ${single ? 'on the screen' : 'with each other'}`}
                  onClick={() => onAlign(axis, edge)}
                >
                  <Icon />
                </Button>
              ))}
            </div>
            {problem && <p className="text-xs text-pretty text-destructive">{problem}</p>}
          </>
        )}
      </div>

      <div className="relative shrink-0">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          aria-label="Search elements"
          placeholder="Search elements"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="pl-8"
        />
      </div>

      <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pb-1">
        {groups.length === 0 && (
          <p className="text-muted-foreground">No elements match “{query.trim()}”.</p>
        )}
        {groups.map(({ label, ids }) => (
          <section key={label}>
            <h3 className="pb-1 text-xs text-muted-foreground">{label}</h3>
            <ul>
              {ids.map((id) => {
                const { isEnabled } = elementOf(params, screen, id)
                const measure = measures.get(id)
                const warning = measure && problemOf(measure)
                return (
                  <li
                    key={id}
                    className={cn(
                      'flex items-center gap-2 rounded-md px-1.5',
                      selection.has(id) ? 'bg-primary/15' : 'hover:bg-muted/50',
                    )}
                  >
                    <Checkbox
                      aria-label={`Show ${ELEMENT_LABELS[id]}`}
                      checked={isEnabled}
                      onCheckedChange={(checked) => onToggle([id], checked === true)}
                    />
                    <button
                      type="button"
                      title={`OSD${screen}_${id}`}
                      onClick={(event) => {
                        if (!isEnabled) return onToggle([id], true)
                        const isAdding = event.shiftKey || event.metaKey || event.ctrlKey
                        const next = new Set(isAdding ? selection : [])
                        if (!isAdding || !next.delete(id)) next.add(id)
                        onSelect(next)
                      }}
                      className={cn(
                        'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                        !isEnabled && 'text-muted-foreground',
                      )}
                    >
                      <span className="truncate">{ELEMENT_LABELS[id]}</span>
                      {warning && (
                        <span title={warning} className="ml-auto shrink-0">
                          <TriangleAlertIcon
                            aria-label={warning}
                            className="size-3.5 text-destructive"
                          />
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
