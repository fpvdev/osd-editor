import { useMemo } from 'react'

import { useHistory } from '@/hooks/useHistory'
import { startHistory } from '@/lib/history'
import { applyChanges, type Changes, type Values } from '@/lib/values'

import { startPicture, usePictureEdits, type PictureState } from './usePictureEdits'

interface RecordingState extends PictureState {
  /** Where the elements are moved to, and which are hidden. */
  changes: Values
}

/** All that changes the saved video of a recorded OSD has one history. */
export function useRecordingEdits(base: Values) {
  const { history, stepped, change, step, canUndo, canRedo } = useHistory<RecordingState>(() =>
    startHistory({ ...startPicture(), changes: new Map() }),
  )

  const { changes } = history.present
  const values: Values = useMemo(() => new Map([...base, ...changes]), [base, changes])

  const steppedFrom: Values | null = useMemo(
    () => stepped && new Map([...base, ...stepped.from.changes]),
    [stepped, base],
  )

  const apply = (added: Changes, mergeKey?: string) => {
    if (added.some(([name, value]) => values.get(name) !== value)) {
      change(
        (present) => ({ ...present, changes: applyChanges(base, present.changes, added) }),
        mergeKey,
      )
    }
  }

  return {
    ...usePictureEdits(history.present, change),
    values,
    /** The values before the last undo or redo. */
    steppedFrom,
    apply,
    step,
    canUndo,
    canRedo,
  }
}
