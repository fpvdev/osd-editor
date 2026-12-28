import { CircleAlertIcon, Redo2Icon, Undo2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface HeaderButtonProps {
  label: string
  icon: ReactNode
  variant?: 'default' | 'outline'
  className?: string
  /** What needs attention behind the button. */
  note?: string | null
  onClick: () => void
}

export function HeaderButton(props: HeaderButtonProps) {
  const { label, icon, variant = 'outline', className, note, onClick } = props
  const hint = note ?? label

  return (
    <Hint text={hint} className={cn(!note && 'lg:hidden')}>
      <Button
        variant={variant}
        size="sm"
        aria-label={hint}
        className={cn('relative', className)}
        onClick={onClick}
      >
        {icon}
        <span className="hidden lg:inline">{label}</span>
        {note && (
          <CircleAlertIcon className="absolute -top-1.5 -right-1.5 size-4.5 fill-amber-400 text-background" />
        )}
      </Button>
    </Hint>
  )
}

interface UndoButtonsProps {
  canUndo: boolean
  canRedo: boolean
  onStep: (type: 'undo' | 'redo') => void
}

export function UndoButtons({ canUndo, canRedo, onStep }: UndoButtonsProps) {
  return (
    <>
      <Hint text="Undo">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Undo"
          disabled={!canUndo}
          onClick={() => onStep('undo')}
        >
          <Undo2Icon />
        </Button>
      </Hint>
      <Hint text="Redo">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Redo"
          disabled={!canRedo}
          onClick={() => onStep('redo')}
        >
          <Redo2Icon />
        </Button>
      </Hint>
    </>
  )
}
