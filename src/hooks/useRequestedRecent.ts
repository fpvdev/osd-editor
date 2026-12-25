import { useEffect, useEffectEvent } from 'react'

/** The start page opens a recent document with this state of the address. */
export const requestRecent = (id: string) => ({ recentId: id })

/** Opens the document that was chosen on the start page. */
export function useRequestedRecent(open: (id: string) => void) {
  const openRequested = useEffectEvent(open)

  useEffect(() => {
    const id: unknown = window.history.state?.recentId

    if (typeof id === 'string') {
      openRequested(id)
    }
  }, [])
}
