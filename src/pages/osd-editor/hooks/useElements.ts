import { useMemo, useState } from 'react'

import type { Changes } from '@/hooks/useParamChanges'
import type { ElementId } from '@/lib/ardupilot/draw'
import type { Display } from '@/lib/ardupilot/goggles'
import {
  alignElements,
  enableElement,
  measureScreen,
  moveElements,
  type Axis,
  type Edge,
} from '@/lib/ardupilot/layout'
import { elementOf, type Params } from '@/lib/ardupilot/params'

type Distance = [columns: number, rows: number]

interface ElementsOptions {
  params: Params
  screen: number
  display: Display
  apply: (changes: Changes, mergeKey?: string) => void
}

const NO_SELECTION = new Set<ElementId>()

/** Selects, moves and copies the elements of one OSD screen. */
export function useElements({ params, screen, display, apply }: ElementsOptions) {
  const [selected, setSelected] = useState(NO_SELECTION)
  const [copied, setCopied] = useState<{ id: ElementId; x: number; y: number }[]>([])
  const [dragged, setDragged] = useState<Changes | null>(null)

  const measures = useMemo(() => measureScreen(params, screen, display), [params, screen, display])

  const shownParams = useMemo(
    () => (dragged ? new Map([...params, ...dragged]) : params),
    [params, dragged],
  )

  const shownMeasures = useMemo(
    () => (dragged ? measureScreen(shownParams, screen, display) : measures),
    [dragged, shownParams, screen, display, measures],
  )

  const selection = useMemo(
    () => new Set([...selected].filter((id) => measures.has(id))),
    [selected, measures],
  )

  const moveBy = (distance: Distance) =>
    moveElements(params, screen, selection, measures, display, distance)

  const toggle = (ids: ElementId[], isEnabled: boolean) => {
    if (isEnabled) {
      apply(ids.flatMap((id) => enableElement(params, screen, id, display)))
      setSelected(new Set(ids))
    } else {
      apply(ids.map((id) => [`OSD${screen}_${id}_EN`, 0]))
      setSelected(new Set([...selected].filter((id) => !ids.includes(id))))
    }
  }

  const paste = () => {
    apply(
      copied.flatMap(({ id, x, y }): Changes => [
        [`OSD${screen}_${id}_EN`, 1],
        [`OSD${screen}_${id}_X`, x],
        [`OSD${screen}_${id}_Y`, y],
      ]),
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
    shownParams,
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
      apply(alignElements(params, screen, selection, measures, display, axis, edge)),
    place: (id: ElementId, axis: 'X' | 'Y', value: number) =>
      apply([[`OSD${screen}_${id}_${axis}`, value]]),
    toggle,
    hide: () => toggle([...selection], false),
    copy: () => setCopied([...selection].map((id) => ({ ...elementOf(params, screen, id), id }))),
    paste,
  }
}

export type Elements = ReturnType<typeof useElements>
