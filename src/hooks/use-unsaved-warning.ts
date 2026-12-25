import { useEffect, useState } from 'react'

/** Warns before the page is closed while the last changes are neither saved nor exported. */
export function useUnsavedWarning(isSaveFailed: boolean, state: unknown) {
  const [exported, setExported] = useState(state)
  const isAtRisk = isSaveFailed && state !== exported

  useEffect(() => {
    if (!isAtRisk) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isAtRisk])

  return { isAtRisk, markExported: () => setExported(state) }
}
