import { useEffect, useState } from 'react'

/** The browser asks before the page is closed. */
export function useCloseWarning(isActive: boolean) {
  useEffect(() => {
    if (!isActive) {
      return
    }

    const warn = (event: BeforeUnloadEvent) => event.preventDefault()

    window.addEventListener('beforeunload', warn)

    return () => window.removeEventListener('beforeunload', warn)
  }, [isActive])
}

/** Warns before the page is closed while the last changes are neither saved nor exported. */
export function useUnsavedWarning(isSaveFailed: boolean, state: unknown) {
  const [exported, setExported] = useState(state)
  const isAtRisk = isSaveFailed && state !== exported

  useCloseWarning(isAtRisk)

  return { isAtRisk, markExported: () => setExported(state) }
}
