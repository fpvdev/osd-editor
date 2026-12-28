import type { LucideIcon } from 'lucide-react'

import { Hint } from '@/components/Hint'
import { SEGMENT_BUTTON } from '@/components/segments'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface SegmentButtonProps {
  label: string
  title?: string
  icon: LucideIcon
  className?: string
  disabled?: boolean
  onClick: () => void
}

export function SegmentButton(props: SegmentButtonProps) {
  const { label, title, icon: Icon, className, disabled, onClick } = props

  return (
    <Hint text={title ?? label}>
      <Button
        variant="ghost"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(SEGMENT_BUTTON, className)}
      >
        <Icon />
      </Button>
    </Hint>
  )
}
