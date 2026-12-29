import { Button } from '@/components/ui/button'

import { SyncIcon, type SyncStatus } from './SyncIcon'

/** The same as of the icons. */
const LABEL_COLORS: Partial<Record<SyncStatus['status'], string>> = {
  found: 'text-primary',
  manual: 'text-primary',
  failed: 'text-amber-400',
}

function labelOf(sync: SyncStatus) {
  switch (sync.status) {
    case 'idle':
      return 'Sync'
    case 'comparing':
      return `Syncing ${Math.round(sync.progress * 100)}%`
    case 'found':
      return 'Synced'
    case 'manual':
      return 'Synced manually'
    case 'failed':
      return 'Not synced'
  }
}

interface SyncButtonProps {
  status: SyncStatus
  isOpen: boolean
  onClick: () => void
}

/** Shows how the OSD is synced with the video, and opens the settings of it. */
export function SyncButton({ status, isOpen, onClick }: SyncButtonProps) {
  return (
    <Button variant="outline" className="tabular-nums" aria-expanded={isOpen} onClick={onClick}>
      <SyncIcon {...status} />
      <span className={LABEL_COLORS[status.status]}>{labelOf(status)}</span>
    </Button>
  )
}
