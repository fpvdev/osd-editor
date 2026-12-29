import { CheckIcon, WandSparklesIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { MatchSource } from '@/lib/video/sync/matchVideo'

import type { MatchState } from '../hooks/useMotionMatch'

import { MomentSelect, type FlightMoments } from './MomentSelect'
import { ShiftFields } from './ShiftFields'

const MATCHED: Record<MatchSource, string> = {
  gyroscope: 'Matched by gyro data from the video',
  picture: 'Matched by turns in the picture',
}

const formatDrift = (drift: number) => `${Math.abs(drift * 100).toFixed(2)}%`

function MatchStatus({ state }: { state: MatchState }) {
  if (state.status === 'comparing') {
    return `Comparing the turns in the video and in the log, ${Math.round(state.progress * 100)}%`
  }

  if (state.status === 'found') {
    return (
      <span className="flex items-center gap-1.5 text-primary">
        <CheckIcon className="size-4 shrink-0" />
        {MATCHED[state.source]}
        {state.drift !== 0 && `, clock drift of ${formatDrift(state.drift)} corrected`}
      </span>
    )
  }

  if (state.status === 'failed') {
    return <span className="text-amber-400">{state.reason}</span>
  }

  return 'Finds the right time by the turns of the aircraft'
}

interface TimeShiftProps {
  log: FlightMoments
  /** By how many seconds the OSD is later than expected. */
  shift: number
  maxShift: number
  state: MatchState
  onMatch: () => void
  onCancel: () => void
  onShift: (shift: number) => void
  /** Gets the time of the log that the shown frame must have. */
  onMoment: (logTime: number) => void
}

/** Matches the log with the video. */
export function TimeShift(props: TimeShiftProps) {
  const { log, shift, maxShift, state } = props
  const { onMatch, onCancel, onShift, onMoment } = props
  const isComparing = state.status === 'comparing'

  return (
    <section className="divide-y rounded-lg border text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3">
        <div className="min-w-56 flex-1 space-y-0.5">
          <h2 className="font-medium">Match the OSD with the video</h2>
          <p role="status" className="text-pretty text-muted-foreground tabular-nums">
            <MatchStatus state={state} />
          </p>
        </div>
        {isComparing ? (
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button variant="secondary" onClick={onMatch}>
            <WandSparklesIcon />
            Match automatically
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-3">
        <ShiftFields shift={shift} maxShift={maxShift} onShift={onShift} />
        <MomentSelect log={log} onChoose={onMoment} />
      </div>
    </section>
  )
}
