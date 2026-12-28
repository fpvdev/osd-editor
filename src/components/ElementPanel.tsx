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
  RotateCcwIcon,
  SearchIcon,
  SearchXIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react'
import { Fragment, useState } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { CustomFields } from '@/components/CustomFields'
import { Hint, HintIcon } from '@/components/Hint'
import { NumberField } from '@/components/NumberField'
import { ViewToggle } from '@/components/ViewToggle'
import { SEGMENT_BUTTON, SEGMENT_FIELD, SEGMENT_INPUT, SEGMENTS } from '@/components/segments'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import type { Elements } from '@/hooks/useElements'
import { INSIDE } from '@/hooks/useOutsideClick'
import type { Measure } from '@/lib/osd/layout'
import type { OsdModel } from '@/lib/osd/model'
import { cn } from '@/lib/utils'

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

interface SegmentButtonProps {
  label: string
  title?: string
  icon: LucideIcon
  className?: string
  onClick: () => void
}

function SegmentButton({ label, title, icon: Icon, className, onClick }: SegmentButtonProps) {
  return (
    <Hint text={title ?? label}>
      <Button
        variant="ghost"
        aria-label={label}
        onClick={onClick}
        className={cn(SEGMENT_BUTTON, className)}
      >
        <Icon />
      </Button>
    </Hint>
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

const NOT_IN_LOG = 'Not in the log, so it is not shown'

interface ElementPanelProps {
  model: OsdModel
  screen: number
  elements: Elements
  /** Elements that the log has no data for. */
  missing?: ReadonlySet<string>
}

export function ElementPanel(props: ElementPanelProps) {
  const { model, screen, elements, missing } = props
  const { labels, elementOf, nameOf } = model
  const { shownValues: values, shownMeasures: measures, selection } = elements
  const [query, setQuery] = useState('')
  const [isMissingShown, setIsMissingShown] = useState(false)
  const search = query.trim().toLowerCase()

  const selected = model.elements.filter((id) => selection.has(id))
  const single = selected.length === 1 ? elementOf(values, screen, selected[0]) : null
  const problem =
    single && measures.has(selected[0]) && problemOf(measures.get(selected[0])!, labels)

  /** The list below stays in place when an element with looks is selected. */
  const hasLooks = Object.keys(model.looks).length > 0
  const looks = single && model.looks[selected[0]]
  const isCustom = selected.length > 0 && selected.every((id) => model.custom?.ids.has(id))
  const custom = isCustom && model.custom?.settings(values)
  const isMovable = selected.some((id) => !model.fixed.has(id))

  const hasMissing = model.elements.some((id) => missing?.has(id))
  const isMissingHidden = hasMissing && !isMissingShown

  const isListed = (id: string) =>
    model.elements.includes(id) &&
    !(isMissingHidden && missing?.has(id)) &&
    `${labels[id]} ${id}`.toLowerCase().includes(search)

  const groups = model.groups
    .map(({ label, ids }) => ({ label, ids: ids.filter(isListed) }))
    .filter(({ ids }) => ids.length > 0)

  return (
    <div {...INSIDE} className="flex min-h-0 flex-col gap-3 text-sm">
      <div
        className={cn(
          'flex min-h-37 shrink-0 flex-col gap-3 rounded-lg border p-3',
          hasLooks && 'min-h-48',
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
                    <span className={cn(!isCustom && 'font-mono')}>
                      {nameOf(screen, selected[0])}
                    </span>
                  ) : (
                    'Move or align them together'
                  )}
                </p>
              </div>
              <div className="-mt-1 -mr-1 flex shrink-0 text-muted-foreground">
                {custom && (
                  <Hint text="Reset to the usual look">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Reset"
                      disabled={!custom.reset}
                      onClick={() => custom.reset && elements.change(custom.reset)}
                    >
                      <RotateCcwIcon />
                    </Button>
                  </Hint>
                )}
                <Hint text="Hide from the screen">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Hide"
                    onClick={() => elements.toggle(selected, false)}
                  >
                    <EyeOffIcon />
                  </Button>
                </Hint>
              </div>
            </div>
            {isMovable ? (
              <div className="grid grid-cols-2 gap-2">
                {AXES.map(({ axis, name, label, back, forward, alignments }) => (
                  <Fragment key={axis}>
                    <div className={SEGMENTS}>
                      <SegmentButton
                        {...back}
                        className="w-9"
                        onClick={() => elements.nudge([back.step[0], back.step[1]])}
                      />
                      <label className={SEGMENT_FIELD}>
                        {name}
                        {single && (
                          <NumberField
                            label={label}
                            value={single[axis]}
                            min={0}
                            max={axis === 'x' ? model.maxColumn : model.maxRow}
                            className={SEGMENT_INPUT}
                            onChange={(value) => elements.place(selected[0], axis, value)}
                          />
                        )}
                      </label>
                      <SegmentButton
                        {...forward}
                        className="w-9"
                        onClick={() => elements.nudge([forward.step[0], forward.step[1]])}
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
                          onClick={() => elements.align(axis, edge)}
                        />
                      ))}
                    </div>
                  </Fragment>
                ))}
                {custom && <CustomFields {...custom} onChange={elements.change} />}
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
                onChange={(look) => elements.setLook(selected[0], Number(look))}
              />
            )}
            {problem && <p className="text-xs text-pretty text-destructive">{problem}</p>}
          </>
        )}
      </div>

      <div className="flex shrink-0 gap-2">
        <div className="relative flex-1">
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
        {hasMissing && (
          <ViewToggle
            label="Show elements that are not in the log"
            isOn={isMissingShown}
            onChange={setIsMissingShown}
          >
            <SearchXIcon />
          </ViewToggle>
        )}
      </div>

      <div className="-mx-1 @container min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pb-1">
        {groups.length === 0 && (
          <p className="text-muted-foreground">
            No elements {isMissingHidden && 'in the log '}match “{query.trim()}”.
          </p>
        )}
        {groups.map(({ label, ids }) => (
          <section key={label}>
            <h3 className="pb-1 text-xs text-muted-foreground">{label}</h3>
            <ul className="@md:grid @md:grid-cols-2 @md:gap-x-4">
              {ids.map((id) => {
                const { isEnabled } = elementOf(values, screen, id)
                const isMissing = missing?.has(id)
                const measure = measures.get(id)
                const warning = measure && problemOf(measure, labels)

                return (
                  <li
                    key={id}
                    className={cn(
                      'flex items-center gap-2 rounded-md px-1.5',
                      selection.has(id) && 'bg-primary/15',
                      !selection.has(id) && !isMissing && 'hover:bg-muted/50',
                    )}
                  >
                    <Checkbox
                      aria-label={`Show ${labels[id]}`}
                      checked={isEnabled}
                      disabled={isMissing}
                      onCheckedChange={(checked) => elements.toggle([id], checked === true)}
                    />
                    <button
                      type="button"
                      title={nameOf(screen, id)}
                      disabled={isMissing}
                      onClick={(event) => {
                        if (!isEnabled) {
                          return elements.toggle([id], true)
                        }

                        const isAdding = event.shiftKey || event.metaKey || event.ctrlKey
                        const next = new Set(isAdding ? selection : [])

                        if (!isAdding || !next.delete(id)) {
                          next.add(id)
                        }

                        elements.select(next)
                      }}
                      className={cn(
                        'flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50',
                        !isEnabled && 'text-muted-foreground',
                      )}
                    >
                      <span className="truncate">{labels[id]}</span>
                    </button>
                    {warning && (
                      <HintIcon text={warning} className="text-destructive">
                        <TriangleAlertIcon className="size-3.5" />
                      </HintIcon>
                    )}
                    {isMissing && (
                      <HintIcon text={NOT_IN_LOG} className="text-muted-foreground opacity-50">
                        <SearchXIcon className="size-3.5" />
                      </HintIcon>
                    )}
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
