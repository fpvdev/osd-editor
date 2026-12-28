import { Redo2Icon, Undo2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'

interface HeaderButtonProps {
  label: string
  icon: ReactNode
  variant?: 'default' | 'outline'
  className?: string
  onClick: () => void
}

export function HeaderButton(props: HeaderButtonProps) {
  const { label, icon, variant = 'outline', className, onClick } = props

  return (
    <Hint text={label} className="lg:hidden">
      <Button
        variant={variant}
        size="sm"
        aria-label={label}
        className={className}
        onClick={onClick}
      >
        {icon}
        <span className="hidden lg:inline">{label}</span>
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
