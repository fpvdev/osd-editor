import { useRef, useState } from 'react'

import { useUndoKeys } from '@/hooks/useUndoKeys'
import { pushState, redo, undo, type History } from '@/lib/history'

const MERGE_MS = 1000

/** Keeps the steps of an editor. They are undone with the keys too. */
export function useHistory<T>(initial: History<T> | (() => History<T>)) {
  const [history, setHistory] = useState(initial)
  /** The state before the last undo or redo. After a change there is none. */
  const [stepped, setStepped] = useState<{ from: T } | null>(null)
  const lastMerge = useRef({ key: '', time: 0 })

  /** Quick changes with the same key become one step. */
  const change = (update: (present: T) => T, mergeKey = '') => {
    const time = performance.now()
    const last = lastMerge.current
    const isMerged = mergeKey !== '' && last.key === mergeKey && time - last.time < MERGE_MS

    lastMerge.current = { key: mergeKey, time }
    setStepped(null)

    setHistory((current) => {
      const next = update(current.present)

      return isMerged ? { ...current, present: next } : pushState(current, next)
    })
  }

  const replace = (next: History<T>) => {
    lastMerge.current.key = ''
    setStepped(null)
    setHistory(next)
  }

  const step = (type: 'undo' | 'redo') => {
    const steps = type === 'undo' ? history.past : history.future

    if (steps.length > 0) {
      lastMerge.current.key = ''
      setStepped({ from: history.present })
      setHistory(type === 'undo' ? undo : redo)
    }
  }

  useUndoKeys(step)

  return {
    history,
    stepped,
    change,
    replace,
    step,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
