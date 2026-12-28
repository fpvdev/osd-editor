import { useMemo, useState } from 'react'

import {
  alignElements,
  enableElement,
  measureScreen,
  moveElements,
  type Axis,
  type Edge,
  type LayoutScreen,
} from '@/lib/osd/layout'
import type { Changes } from '@/lib/values'

type Distance = [columns: number, rows: number]

const NO_SELECTION = new Set<string>()

/** Selects, moves and copies the elements of one OSD screen. */
export function useElements(
  { model, values, screen, display, missing }: LayoutScreen,
  apply: (changes: Changes, mergeKey?: string) => void,
) {
  const [selected, setSelected] = useState(NO_SELECTION)
  const [copied, setCopied] = useState<{ id: string; x: number; y: number }[]>([])
  const [dragged, setDragged] = useState<Changes | null>(null)

  const target = useMemo(
    () => ({ model, values, screen, display, missing }),
    [model, values, screen, display, missing],
  )

  const measures = useMemo(() => measureScreen(target), [target])

  const shown = useMemo(
    () => (dragged ? { ...target, values: new Map([...values, ...dragged]) } : target),
    [target, values, dragged],
  )

  const shownMeasures = useMemo(
    () => (dragged ? measureScreen(shown) : measures),
    [dragged, shown, measures],
  )

  const selection = useMemo(
    () => new Set([...selected].filter((id) => measures.has(id))),
    [selected, measures],
  )

  const moveBy = (distance: Distance) => moveElements(target, selection, measures, distance)

  const toggle = (ids: string[], isEnabled: boolean) => {
    if (isEnabled) {
      apply(ids.flatMap((id) => enableElement(target, id)))
      setSelected(new Set(ids))
    } else {
      apply(ids.flatMap((id) => model.changeElement(values, screen, id, { isEnabled: false })))
      setSelected(new Set([...selected].filter((id) => !ids.includes(id))))
    }
  }

  const paste = () => {
    apply(
      copied.flatMap(({ id, x, y }) =>
        model.changeElement(values, screen, id, { isEnabled: true, x, y }),
      ),
    )

    setSelected(new Set(copied.map(({ id }) => id)))
  }

  const drop = () => {
    if (dragged) {
      apply(dragged)
    }

    setDragged(null)
  }

  return {
    measures,
    /** With the elements where they are dragged now. */
    shownValues: shown.values,
    shownMeasures,
    selection,
    canPaste: copied.length > 0,
    select: setSelected,
    selectAll: () => setSelected(new Set(measures.keys())),
    selectNone: () => setSelected(NO_SELECTION),
    drag: (distance: Distance) => setDragged(moveBy(distance)),
    cancelDrag: () => setDragged(null),
    drop,
    nudge: (distance: Distance) =>
      apply(moveBy(distance), `nudge ${screen} ${[...selection].join()}`),
    align: (axis: Axis, edge: Edge) =>
      apply(alignElements(target, selection, measures, axis, edge)),
    place: (id: string, axis: Axis, value: number) =>
      apply(
        model.changeElement(values, screen, id, { [axis]: value }),
        `place ${screen} ${id} ${axis}`,
      ),
    setLook: (id: string, look: number) => apply(model.changeElement(values, screen, id, { look })),
    toggle,
    hide: () => toggle([...selection], false),
    copy: () =>
      setCopied([...selection].map((id) => ({ ...model.elementOf(values, screen, id), id }))),
    paste,
  }
}

export type Elements = ReturnType<typeof useElements>
