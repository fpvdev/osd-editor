import { useState } from 'react'

import type { SyncState } from './useVideoSync'

/** The settings of the sync are hidden until they are needed. After a failure they open at once. */
export function useSyncBlock(state: SyncState | null) {
  const [isOpened, setOpened] = useState(false)
  const [closedFailure, setClosedFailure] = useState<SyncState | null>(null)
  const isOpen = isOpened || (state?.status === 'failed' && state !== closedFailure)

  return {
    isOpen,
    toggle: () => {
      setOpened(!isOpen)
      setClosedFailure(state)
    },
  }
}
