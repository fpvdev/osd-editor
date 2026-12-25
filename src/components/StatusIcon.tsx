import { CheckIcon, TriangleAlertIcon, XIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

/** The shifts put the drawings, and not their frames, in the middle of the circle. */
const STATUSES = {
  done: { Icon: CheckIcon, color: 'bg-primary/15 text-primary', shift: 'translate-y-[0.5px]' },
  question: {
    Icon: TriangleAlertIcon,
    color: 'bg-amber-400/15 text-amber-400',
    shift: '-translate-y-[1.5px]',
  },
  failed: { Icon: XIcon, color: 'bg-destructive/15 text-destructive', shift: '' },
}

export type Status = keyof typeof STATUSES

/** The large icon over the title of a result. */
export function StatusIcon({ status }: { status: Status }) {
  const { Icon, color, shift } = STATUSES[status]

  return (
    <span
      className={cn(
        'mb-3 flex size-12 animate-in items-center justify-center rounded-full duration-300 fade-in zoom-in-50',
        color,
      )}
    >
      <Icon className={cn('size-6', shift)} strokeWidth={2.5} />
    </span>
  )
}
