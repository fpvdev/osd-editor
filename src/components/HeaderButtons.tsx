import { Redo2Icon, Undo2Icon } from 'lucide-react'
import type { ReactNode } from 'react'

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
    <Button
      variant={variant}
      size="sm"
      aria-label={label}
      title={label}
      className={className}
      onClick={onClick}
    >
      {icon}
      <span className="hidden lg:inline">{label}</span>
    </Button>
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
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Undo"
        title="Undo"
        disabled={!canUndo}
        onClick={() => onStep('undo')}
      >
        <Undo2Icon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Redo"
        title="Redo"
        disabled={!canRedo}
        onClick={() => onStep('redo')}
      >
        <Redo2Icon />
      </Button>
    </>
  )
}
