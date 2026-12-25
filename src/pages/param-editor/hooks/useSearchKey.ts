import { useEffect, type RefObject } from 'react'

import { isDialogOpen } from '@/hooks/useUndoKeys'

/** The browser finds only the rows on the screen. The second press opens its own search. */
export function useSearchKey(search: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'f') {
        return
      }

      if (isDialogOpen() || document.activeElement === search.current) {
        return
      }

      event.preventDefault()
      search.current?.select()
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [search])
}
