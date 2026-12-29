import { WandSparklesIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { SyncSource } from '@/lib/video/sync/syncVideo'

import { MomentSelect, type FlightMoments } from './MomentSelect'
import { ShiftFields } from './ShiftFields'
import { SyncIcon, type SyncStatus } from './SyncIcon'

const SYNCED: Record<SyncSource, string> = {
  gyroscope: 'Synced by gyro data from the video',
  picture: 'Synced by turns in the picture',
}

const STATUS_COLORS: Partial<Record<SyncStatus['status'], string>> = {
  found: 'text-primary',
  failed: 'text-amber-400',
}

const formatDrift = (drift: number) => `${Math.abs(drift * 100).toFixed(2)}%`

function describe(sync: SyncStatus) {
  switch (sync.status) {
    case 'idle':
      return 'Finds the right time by the turns of the aircraft'
    case 'comparing':
      return `Comparing the turns in the video and in the log, ${Math.round(sync.progress * 100)}%`
    case 'found':
      return sync.drift === 0
        ? SYNCED[sync.source]
        : `${SYNCED[sync.source]}, clock drift of ${formatDrift(sync.drift)} corrected`
    case 'manual':
      return 'Synced manually'
    case 'failed':
      return sync.reason
  }
}

interface TimeShiftProps {
  log: FlightMoments
  /** By how many seconds the OSD is later than expected. */
  shift: number
  maxShift: number
  status: SyncStatus
  onSync: () => void
  onCancel: () => void
  onShift: (shift: number) => void
  /** Gets the time of the log that the shown frame must have. */
  onMoment: (logTime: number) => void
}

/** Syncs the log with the video. */
export function TimeShift(props: TimeShiftProps) {
  const { log, shift, maxShift, status, onSync, onCancel, onShift, onMoment } = props

  return (
    <section
      aria-label="Sync the OSD with the video"
      className="space-y-2 rounded-lg border p-3 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          role="status"
          className={cn(
            'flex items-center gap-1.5 text-muted-foreground tabular-nums [&_svg]:size-4 [&_svg]:shrink-0',
            STATUS_COLORS[status.status],
          )}
        >
          <SyncIcon {...status} />
          {describe(status)}
        </p>
        {status.status === 'comparing' ? (
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button variant="secondary" onClick={onSync}>
            <WandSparklesIcon />
            Sync automatically
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ShiftFields shift={shift} maxShift={maxShift} onShift={onShift} />
        <MomentSelect log={log} onChoose={onMoment} />
      </div>
    </section>
  )
}
