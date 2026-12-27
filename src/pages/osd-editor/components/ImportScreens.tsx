import { useMemo, useState, type ReactNode } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { CheckField } from '@/components/Fields'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { FALLBACK_DISPLAY } from '@/lib/osd/goggles'
import {
  filledScreens,
  planImport,
  sourceGrid,
  type ImportedScreens,
  type ImportPlan,
  type ImportSource,
  type ImportTarget,
} from '@/lib/osd/importScreens'
import { gridLabel, GRIDS } from '@/lib/osd/model'
import { firmwareLabel } from '@/lib/symbols'

import { useLayoutGoggles } from '../hooks/useGoggles'

const NOTHING = 'nothing'

const elementCount = (count: number) => `${count} ${count === 1 ? 'element' : 'elements'}`

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] sm:grid-cols-[7rem_minmax(0,1fr)] items-center gap-3">
      <span className="truncate" title={label}>
        {label}
      </span>
      {children}
    </div>
  )
}

/** The grid of the goggles that the source is made for. */
function useSourceGrid(source: ImportSource) {
  const { model, values } = source
  const [goggles] = useLayoutGoggles(model.goggles, values, () => {})

  const guessed = useMemo(() => {
    const display = model.displayOf(goggles, values, filledScreens(source)[0].id, 'wide')

    return sourceGrid(source, (display ?? FALLBACK_DISPLAY).visible)
  }, [source, model, values, goggles])

  const [chosen, setChosen] = useState<string | null>(null)
  const isUsual = GRIDS.some((grid) => gridLabel(grid) === gridLabel(guessed))
  const grids = isUsual ? GRIDS : [guessed, ...GRIDS]

  return {
    grid: grids.find((grid) => gridLabel(grid) === chosen) ?? guessed,
    options: grids.map((grid) => ({ id: gridLabel(grid), label: gridLabel(grid) })),
    choose: setChosen,
  }
}

function Report({ plan, firmware }: { plan: ImportPlan; firmware: string }) {
  const { missing, replaced, hasKeptPlaces } = plan

  if (missing.length === 0 && replaced.length === 0 && !hasKeptPlaces) {
    return null
  }

  return (
    <div className="space-y-3 rounded-lg border px-3 py-2.5 text-pretty">
      {missing.length > 0 && (
        <div>
          <p className="font-medium">{firmware} cannot show these, so they are left out</p>
          <p className="text-muted-foreground">{missing.join(', ')}</p>
        </div>
      )}
      {replaced.length > 0 && (
        <div>
          <p className="font-medium">Replaced with the closest</p>
          <ul className="text-muted-foreground">
            {replaced.map(({ from, to }) => (
              <li key={from}>
                {from} → {to}
              </li>
            ))}
          </ul>
        </div>
      )}
      {hasKeptPlaces && (
        <p className="text-muted-foreground">
          An element has one place in all profiles of {firmware}, so some of them stay where another
          profile has them.
        </p>
      )}
    </div>
  )
}

interface ImportScreensProps {
  source: ImportSource
  target: ImportTarget
  /** Everything in the target is new, so its settings can be replaced. */
  isNew?: boolean
  onImport: (imported: ImportedScreens) => void
  onBack: () => void
}

/** Chooses which screens are taken and tells what happens with their elements. */
export function ImportScreens(props: ImportScreensProps) {
  const { source, target, isNew = false, onImport, onBack } = props
  const [hasSettings, setHasSettings] = useState(isNew)
  const { grid, options, choose } = useSourceGrid(source)
  const filled = useMemo(() => filledScreens(source), [source])

  const [screens, setScreens] = useState<ReadonlyMap<number, number>>(
    () =>
      new Map(target.model.screens.slice(0, filled.length).map(({ id }, i) => [id, filled[i].id])),
  )

  const plan = useMemo(
    () => planImport(source, target, { grid, screens, hasSettings }),
    [source, target, grid, screens, hasSettings],
  )

  const isSame = source.model.firmware === target.model.firmware

  const screenOptions = [
    { id: NOTHING, label: isNew ? 'Nothing' : 'Keep as it is' },
    ...filled.map(({ id, label, count }) => ({
      id: String(id),
      label: `${label} · ${elementCount(count)}`,
    })),
  ]

  const chooseScreen = (screen: number, value: string) => {
    const next = new Map(screens)

    if (value === NOTHING) {
      next.delete(screen)
    } else {
      next.set(screen, Number(value))
    }

    // The screens are filled in their own order, whatever is chosen first.
    setScreens(new Map([...next].sort(([a], [b]) => a - b)))
  }

  return (
    <>
      <div className="space-y-2">
        {target.model.screens.map(({ id, label }) => (
          <Row key={id} label={label}>
            <ChoiceSelect
              label={label}
              className="w-full"
              options={screenOptions}
              value={String(screens.get(id) ?? NOTHING)}
              onChange={(value) => chooseScreen(id, value)}
            />
          </Row>
        ))}
      </div>
      <Row label="Original grid">
        <ChoiceSelect
          label="Original grid"
          className="w-full"
          options={options}
          value={gridLabel(grid)}
          onChange={choose}
        />
      </Row>
      <CheckField checked={hasSettings} onChange={setHasSettings}>
        {isSame ? 'Take the other OSD settings too' : 'Take the units and warning levels too'}
      </CheckField>
      <Report plan={plan} firmware={firmwareLabel(target.model.firmware)} />
      <DialogFooter>
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button
          disabled={plan.count === 0}
          onClick={() => onImport({ changes: plan.changes, screens: [...screens.keys()] })}
        >
          {isNew ? 'Convert' : 'Import'} {elementCount(plan.count)}
        </Button>
      </DialogFooter>
    </>
  )
}
