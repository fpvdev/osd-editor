import { useEffect, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'wouter'

import { guardRoute } from '@/hooks/useHashRoute'
import { useCloseWarning } from '@/hooks/useUnsavedWarning'

/** Asks before the opened files are lost with the page. */
export function useLeaveGuard(isActive: boolean, close: () => void) {
  const [, navigate] = useLocation()
  /** The path to go to after the answer. */
  const [target, setTarget] = useState<string | null>(null)

  useCloseWarning(isActive)
  useEffect(() => (isActive ? guardRoute(setTarget) : undefined), [isActive])

  return {
    isAsking: target !== null,
    /** For the links of the header. */
    ask: (event: MouseEvent, path: string) => {
      event.preventDefault()
      setTarget(path)
    },
    stay: () => setTarget(null),
    leave: () => {
      // The guard has to be gone before the address changes.
      flushSync(() => {
        setTarget(null)
        close()
      })

      navigate(target!)
    },
  }
}
