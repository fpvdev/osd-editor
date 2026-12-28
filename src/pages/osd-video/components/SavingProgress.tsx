import type { Ref } from 'react'

import { ProgressLine } from '@/components/ProgressLine'
import { formatTime } from '@/lib/time'
import { cn } from '@/lib/utils'

const PREVIEW_WIDTH = 960

interface SavingProgressProps {
  /** Shows the last saved frame. */
  preview: Ref<HTMLCanvasElement>
  /** Width to height. */
  aspect: number
  isTransparent: boolean
  /** From 0 to 1. */
  progress: number
  /** Milliseconds. */
  timeLeft: number | null
}

export function SavingProgress(props: SavingProgressProps) {
  const { preview, aspect, isTransparent, progress, timeLeft } = props

  return (
    <div className="space-y-3">
      <canvas
        ref={preview}
        role="img"
        aria-label="The last saved frame"
        width={PREVIEW_WIDTH}
        height={Math.round(PREVIEW_WIDTH / aspect)}
        className={cn(
          'mx-auto max-h-[45svh] max-w-full rounded-lg',
          isTransparent ? 'backdrop-checker' : 'bg-black',
        )}
      />
      <ProgressLine label="Saving" value={progress} />
      <p className="text-sm text-muted-foreground tabular-nums">
        {timeLeft === null
          ? 'Keep this tab open'
          : `About ${formatTime(timeLeft / 1000)} left. Keep this tab open`}
      </p>
    </div>
  )
}
