import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignEndHorizontalIcon,
  AlignEndVerticalIcon,
  AlignStartHorizontalIcon,
  AlignStartVerticalIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  EyeOffIcon,
  SearchIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useState } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { NumberField } from '@/components/NumberField'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { INSIDE } from '@/hooks/useOutsideClick'
import type { Axis, Edge, Measure, Measures } from '@/lib/osd/layout'
import type { OsdModel } from '@/lib/osd/model'
import { cn } from '@/lib/utils'
import type { Values } from '@/lib/values'

const AXES = [
  {
    axis: 'x',
    name: 'X',
    label: 'Column',
    back: { label: 'Move left', icon: ChevronLeftIcon, step: [-1, 0] },
    forward: { label: 'Move right', icon: ChevronRightIcon, step: [1, 0] },
    alignments: [
      { label: 'Align left', icon: AlignStartVerticalIcon, edge: 'start' },
      { label: 'Center horizontally', icon: AlignCenterVerticalIcon, edge: 'center' },
      { label: 'Align right', icon: AlignEndVerticalIcon, edge: 'end' },
    ],
  },
  {
    axis: 'y',
    name: 'Y',
    label: 'Row',
    back: { label: 'Move up', icon: ChevronUpIcon, step: [0, -1] },
    forward: { label: 'Move down', icon: ChevronDownIcon, step: [0, 1] },
    alignments: [
      { label: 'Align top', icon: AlignStartHorizontalIcon, edge: 'start' },
      { label: 'Center vertically', icon: AlignCenterHorizontalIcon, edge: 'center' },
      { label: 'Align bottom', icon: AlignEndHorizontalIcon, edge: 'end' },
    ],
  },
] as const

const SEGMENTS =
  'flex h-8 items-stretch overflow-hidden rounded-lg border dark:border-input dark:bg-input/30'

interface SegmentButtonProps {
  label: string
  title?: string
  icon: LucideIcon
  className?: string
  onClick: () => void
}

function SegmentButton({ label, title, icon: Icon, className, onClick }: SegmentButtonProps) {
  return (
    <Button
      variant="ghost"
      aria-label={label}
      title={title ?? label}
      onClick={onClick}
      className={cn(
        'h-full rounded-none border-0 px-0 text-muted-foreground focus-visible:ring-inset',
        className,
      )}
    >
      <Icon />
    </Button>
  )
}

function problemOf({ isCut, overlaps }: Measure, labels: Record<string, string>) {
  const problems = [
    isCut && 'Does not fit the screen of the goggles',
    overlaps.size > 0 &&
      `Overlaps with ${[...overlaps].map((id) => labels[id].toLowerCase()).join(', ')}`,
  ]

  return problems.filter(Boolean).join('. ')
}

interface ElementPanelProps {
  model: OsdModel
  values: Values
  screen: number
  measures: Measures
  selection: Set<string>
  onSelect: (selection: Set<string>) => void
  onToggle: (ids: string[], isEnabled: boolean) => void
  onNudge: (step: [number, number]) => void
  onAlign: (axis: Axis, edge: Edge) => void
  onPlace: (id: string, axis: Axis, value: number) => void
  onLook: (id: string, look: number) => void
}

export function ElementPanel(props: ElementPanelProps) {
  const { model, values, screen, measures, selection } = props
  const { elements, labels, elementOf, nameOf } = model
  const { onSelect, onToggle, onNudge, onAlign, onPlace, onLook } = props
  const [query, setQuery] = useState('')
  const search = query.trim().toLowerCase()

  const selected = elements.filter((id) => selection.has(id))
  const single = selected.length === 1 ? elementOf(values, screen, selected[0]) : null
  const problem =
    single && measures.has(selected[0]) && problemOf(measures.get(selected[0])!, labels)

  /** The list below stays in place when an element with looks is selected. */
  const hasLooks = Object.keys(model.looks).length > 0
  const looks = single && model.looks[selected[0]]
  const isMovable = selected.some((id) => !model.fixed.has(id))

  const groups = model.groups
    .map(({ label, ids }) => ({
      label,
      ids: ids.filter(
        (id) => elements.includes(id) && `${labels[id]} ${id}`.toLowerCase().includes(search),
      ),
    }))
    .filter(({ ids }) => ids.length > 0)

  return (
    <div {...INSIDE} className="flex min-h-0 flex-col gap-3 text-sm">
      <div
        className={cn(
          'flex shrink-0 flex-col gap-3 rounded-lg border p-3',
          hasLooks ? 'min-h-48' : 'min-h-37',
        )}
      >
        {selected.length === 0 ? (
          <p className="m-auto max-w-60 text-center text-pretty text-muted-foreground">
            Drag an element on the screen. Hold Shift or draw a frame to select several.
          </p>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate font-medium">
                  {single ? labels[selected[0]] : `${selected.length} elements`}
                </h2>
                <p className="truncate text-xs text-muted-foreground">
                  {single ? (
                    <span className="font-mono">{nameOf(screen, selected[0])}</span>
                  ) : (
                    'Move or align them together'
                  )}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Hide"
                title="Hide from the screen"
                onClick={() => onToggle(selected, false)}
                className="-mt-1 -mr-1 text-muted-foreground"
              >
                <EyeOffIcon />
              </Button>
            </div>
            {isMovable ? (
              <div className="grid grid-cols-2 gap-2">
                {AXES.map(({ axis, name, label, back, forward, alignments }) => (
                  <Fragment key={axis}>
                    <div className={SEGMENTS}>
                      <SegmentButton
                        {...back}
                        className="w-9"
                        onClick={() => onNudge([back.step[0], back.step[1]])}
                      />
                      <label className="flex min-w-0 flex-1 items-center justify-center gap-1 text-muted-foreground focus-within:bg-muted">
                        {name}
                        {single && (
                          <NumberField
                            label={label}
                            value={single[axis]}
                            min={0}
                            max={axis === 'x' ? model.maxColumn : model.maxRow}
                            className="h-full w-7 rounded-none border-0 bg-transparent px-0 text-center text-foreground tabular-nums focus-visible:ring-0 dark:bg-transparent"
                            onChange={(value) => onPlace(selected[0], axis, value)}
                          />
                        )}
                      </label>
                      <SegmentButton
                        {...forward}
                        className="w-9"
                        onClick={() => onNudge([forward.step[0], forward.step[1]])}
                      />
                    </div>
                    <div
                      role="group"
                      aria-label={single ? 'Align with the screen' : 'Align with each other'}
                      className={SEGMENTS}
                    >
                      {alignments.map(({ label: edgeName, icon, edge }) => (
                        <SegmentButton
                          key={edge}
                          label={edgeName}
                          title={`${edgeName} ${single ? 'on the screen' : 'with each other'}`}
                          icon={icon}
                          className="flex-1"
                          onClick={() => onAlign(axis, edge)}
                        />
                      ))}
                    </div>
                  </Fragment>
                ))}
              </div>
            ) : (
              <p className="text-pretty text-muted-foreground">
                The firmware always draws it in the same place.
              </p>
            )}
            {looks && (
              <ChoiceSelect
                label="Look"
                options={looks.map((look, i) => ({ id: String(i), label: look }))}
                value={String(single.look)}
                className="w-full"
                onChange={(look) => onLook(selected[0], Number(look))}
              />
            )}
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

      <div className="-mx-1 @container min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pb-1">
        {groups.length === 0 && (
          <p className="text-muted-foreground">No elements match “{query.trim()}”.</p>
        )}
        {groups.map(({ label, ids }) => (
          <section key={label}>
            <h3 className="pb-1 text-xs text-muted-foreground">{label}</h3>
            <ul className="@md:grid @md:grid-cols-2 @md:gap-x-4">
              {ids.map((id) => {
                const { isEnabled } = elementOf(values, screen, id)
                const measure = measures.get(id)
                const warning = measure && problemOf(measure, labels)

                return (
                  <li
                    key={id}
                    className={cn(
                      'flex items-center gap-2 rounded-md px-1.5',
                      selection.has(id) ? 'bg-primary/15' : 'hover:bg-muted/50',
                    )}
                  >
                    <Checkbox
                      aria-label={`Show ${labels[id]}`}
                      checked={isEnabled}
                      onCheckedChange={(checked) => onToggle([id], checked === true)}
                    />
                    <button
                      type="button"
                      title={nameOf(screen, id)}
                      onClick={(event) => {
                        if (!isEnabled) {
                          return onToggle([id], true)
                        }

                        const isAdding = event.shiftKey || event.metaKey || event.ctrlKey
                        const next = new Set(isAdding ? selection : [])

                        if (!isAdding || !next.delete(id)) {
                          next.add(id)
                        }

                        onSelect(next)
                      }}
                      className={cn(
                        'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                        !isEnabled && 'text-muted-foreground',
                      )}
                    >
                      <span className="truncate">{labels[id]}</span>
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
