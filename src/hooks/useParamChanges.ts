import { useMemo, useState } from 'react'

import { useHistory } from '@/hooks/useHistory'
import type { ParamFile } from '@/lib/paramFiles'
import {
  acceptChanges,
  applyChanges,
  type Changes,
  type ValueFormat,
  type Values,
} from '@/lib/values'

/** The parameters of a file and what is changed in them. */
export function useParamChanges(file: ParamFile, format: ValueFormat) {
  const [source, setSource] = useState(file.source)
  const { history, stepped, change, replace, step, canUndo, canRedo } = useHistory(file.history)
  const base = useMemo(() => format.parse(source), [format, source])
  const changes = history.present
  const params: Values = useMemo(() => new Map([...base, ...changes]), [base, changes])

  const steppedFrom: Values | null = useMemo(
    () => stepped && new Map([...base, ...stepped.from]),
    [base, stepped],
  )

  const apply = (added: Changes, mergeKey?: string) => {
    if (added.some(([name, value]) => params.get(name) !== value)) {
      change((present) => applyChanges(base, present, added), mergeKey)
    }
  }

  /** Gives the values of the file again. */
  const revert = (names: string[]) => {
    if (names.some((name) => changes.has(name))) {
      change((present) => new Map([...present].filter(([name]) => !names.includes(name))))
    }
  }

  /** The written values are not changes anymore. */
  const accept = (written: Values) => {
    const accepted = acceptChanges(format, source, history, written)

    setSource(accepted.source)
    replace(accepted.history)
  }

  return {
    source,
    base,
    params,
    changes,
    history,
    /** The parameters before the last undo or redo. */
    steppedFrom,
    apply,
    revert,
    accept,
    step,
    canUndo,
    canRedo,
  }
}
