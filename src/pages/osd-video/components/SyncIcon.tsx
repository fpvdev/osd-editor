import { CheckIcon, TriangleAlertIcon, WandSparklesIcon } from 'lucide-react'

import { Spinner } from '@/components/ui/spinner'

import type { SyncState } from '../hooks/useVideoSync'

/** A shift by hand counts more than what the search has found. */
export type SyncStatus = SyncState | { status: 'manual' }

export function SyncIcon({ status }: SyncStatus) {
  if (status === 'comparing') {
    return <Spinner aria-hidden />
  }

  if (status === 'failed') {
    return <TriangleAlertIcon className="text-amber-400" />
  }

  return status === 'idle' ? <WandSparklesIcon /> : <CheckIcon className="text-primary" />
}
