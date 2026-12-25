import { useCallback, useMemo, useRef, useState } from 'react'

import { useUndoKeys } from '@/hooks/useUndoKeys'
import { acceptChanges, parseParams } from '@/lib/ardupilot/file'
import { applyParams, type Params } from '@/lib/ardupilot/params'
import type { ParamFile } from '@/lib/ardupilot/recent'
import { pushState, redo, undo, type History } from '@/lib/history'

const MERGE_MS = 1000

export type Changes = [name: string, value: number][]

export function useParamChanges(file: ParamFile) {
  const [{ source, history }, setState] = useState({ source: file.source, history: file.history })

  const setHistory = useCallback(
    (update: (history: History<Params>) => History<Params>) =>
      setState((current) => ({ ...current, history: update(current.history) })),
    [],
  )

  const base = useMemo(() => parseParams(source), [source])
  const lastMerge = useRef({ key: '', time: 0 })
  const changes = history.present
  const params: Params = useMemo(() => new Map([...base, ...changes]), [base, changes])

  /** Quick changes with the same key become one step of the history. */
  const apply = (added: Changes, mergeKey = '') => {
    if (added.every(([name, value]) => params.get(name) === value)) {
      return
    }

    const time = performance.now()
    const last = lastMerge.current
    const isMerged = mergeKey !== '' && last.key === mergeKey && time - last.time < MERGE_MS

    lastMerge.current = { key: mergeKey, time }

    setHistory((current) => {
      const next = applyParams(base, current.present, added)

      return isMerged ? { ...current, present: next } : pushState(current, next)
    })
  }

  /** Gives the values of the file again. */
  const revert = (names: string[]) => {
    if (!names.some((name) => changes.has(name))) {
      return
    }

    lastMerge.current.key = ''

    setHistory((current) => {
      const left = [...current.present].filter(([name]) => !names.includes(name))

      return pushState(current, new Map(left))
    })
  }

  /** The written values are not changes anymore. */
  const accept = (written: Params) => {
    lastMerge.current.key = ''
    setState((current) => acceptChanges(current.source, current.history, written))
  }

  const step = useCallback(
    (type: 'undo' | 'redo') => {
      lastMerge.current.key = ''
      setHistory(type === 'undo' ? undo : redo)
    },
    [setHistory],
  )

  useUndoKeys(step)

  return {
    source,
    base,
    params,
    changes,
    history,
    apply,
    revert,
    accept,
    step,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
  }
}
