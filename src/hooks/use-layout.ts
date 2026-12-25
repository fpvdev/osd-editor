import { useCallback, useMemo, useRef, useState } from 'react'
import { useUndoKeys } from '@/hooks/use-undo-keys'
import { parseParams } from '@/lib/ardupilot/file'
import { applyParams, type Params } from '@/lib/ardupilot/params'
import type { Layout } from '@/lib/ardupilot/recent'
import { pushState, redo, undo } from '@/lib/history'

const MERGE_MS = 1000

export type Changes = [name: string, value: number][]

export function useLayout({ source, history: initial }: Layout) {
  const base = useMemo(() => parseParams(source), [source])
  const [history, setHistory] = useState(initial)
  const lastMerge = useRef({ key: '', time: 0 })
  const changes = history.present
  const params: Params = useMemo(() => new Map([...base, ...changes]), [base, changes])

  /** Quick changes with the same key become one step of the history. */
  const apply = (added: Changes, mergeKey = '') => {
    if (added.every(([name, value]) => params.get(name) === value)) return
    const time = performance.now()
    const last = lastMerge.current
    const isMerged = mergeKey !== '' && last.key === mergeKey && time - last.time < MERGE_MS
    lastMerge.current = { key: mergeKey, time }
    setHistory((current) => {
      const next = applyParams(base, current.present, added)
      return isMerged ? { ...current, present: next } : pushState(current, next)
    })
  }

  const step = useCallback((type: 'undo' | 'redo') => {
    lastMerge.current.key = ''
    setHistory(type === 'undo' ? undo : redo)
  }, [])
  useUndoKeys(step)

  return {
    base,
    params,
    changes,
    history,
    apply,
    step,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
