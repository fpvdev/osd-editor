import { useMemo } from 'react'

import { useHistory } from '@/hooks/useHistory'
import { startHistory } from '@/lib/history'
import type { ParamFile } from '@/lib/paramFiles'
import { applyChanges, type Changes, type ValueFormat, type Values } from '@/lib/values'

import { startPicture, usePictureEdits, type PictureState } from './usePictureEdits'

interface VideoState extends PictureState {
  layout: ParamFile
  /** What is changed in the layout, together with its custom elements. */
  changes: Values
  /** Null for the same screens as in the flight. */
  screen: string | null
}

/** What an opened layout begins with. */
export const layoutChanges = ({ custom, history }: ParamFile): Values =>
  new Map([...(custom ?? []), ...history.present])

/** All that changes the saved video has one history. */
export function useVideoEdits(first: ParamFile, format: ValueFormat) {
  const { history, stepped, change, step, canUndo, canRedo } = useHistory<VideoState>(() =>
    startHistory({
      ...startPicture(),
      layout: first,
      changes: layoutChanges(first),
      screen: null,
    }),
  )

  const picture = usePictureEdits(history.present, change)
  const { layout, changes, screen } = history.present
  const base = useMemo(() => format.parse(layout.source), [format, layout.source])

  const params: Values = useMemo(() => new Map([...base, ...changes]), [base, changes])

  /** Another layout has other elements, and not the same ones that were changed. */
  const steppedFrom: Values | null = useMemo(() => {
    if (!stepped) {
      return null
    }

    return stepped.from.layout === layout ? new Map([...base, ...stepped.from.changes]) : params
  }, [stepped, layout, base, params])

  const update = (added: Partial<VideoState>) => change((present) => ({ ...present, ...added }))

  const apply = (added: Changes, mergeKey?: string) => {
    if (added.some(([name, value]) => params.get(name) !== value)) {
      change(
        (present) => ({ ...present, changes: applyChanges(base, present.changes, added) }),
        mergeKey,
      )
    }
  }

  return {
    ...picture,
    layout,
    changes,
    params,
    /** The parameters before the last undo or redo. */
    steppedFrom,
    screen,
    apply,
    openLayout: (next: ParamFile) => update({ layout: next, changes: layoutChanges(next) }),
    chooseScreen: (next: string | null) => update({ screen: next }),
    step,
    canUndo,
    canRedo,
  }
}

export type VideoEdits = ReturnType<typeof useVideoEdits>
