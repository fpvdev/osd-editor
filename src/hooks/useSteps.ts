import { useCallback, useEffect, useRef, useState } from 'react'

import { finishSteps, type Steps } from '@/lib/steps'

const BUDGET_MS = 8

type Task<T> = () => Steps<T>

/**
 * Runs a memoized task in short slices. The previous value stays until the next one is ready.
 * A running task is finished even when a newer one waits, so that dragging a slider shows progress.
 */
export function useSteps<T>(task: Task<T> | null) {
  const [done, setDone] = useState<{ task: Task<T>; value: T } | null>(null)
  const latest = useRef(task)
  const timer = useRef<number | null>(null)

  const start = useCallback(() => {
    let current = latest.current
    let steps = current?.()

    const work = () => {
      timer.current = null

      if (!current || !steps) {
        return
      }

      const deadline = performance.now() + BUDGET_MS
      let step = steps.next()

      while (!step.done && performance.now() < deadline) {
        step = steps.next()
      }

      if (step.done) {
        setDone({ task: current, value: step.value })

        if (latest.current === current) {
          return
        }

        current = latest.current
        steps = current?.()
      }

      timer.current = window.setTimeout(work)
    }

    work()
  }, [])

  useEffect(() => {
    latest.current = task

    if (timer.current === null) {
      timer.current = window.setTimeout(start)
    }
  }, [task, start])

  useEffect(
    () => () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current)
      }

      timer.current = null
    },
    [],
  )

  const value = done?.value ?? null
  /** Returns the value of the newest task, without waiting for the slices. */
  const finish = () => (task && done?.task !== task ? finishSteps(task()) : value)

  return { value, isBusy: task !== null && done?.task !== task, finish }
}
