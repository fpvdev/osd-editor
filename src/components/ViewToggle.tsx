import type { ReactNode } from 'react'

import { Hint } from '@/components/Hint'
import { Toggle } from '@/components/ui/toggle'

interface ViewToggleProps {
  label: string
  isOn: boolean
  onChange: (isOn: boolean) => void
  children: ReactNode
}

export function ViewToggle({ label, isOn, onChange, children }: ViewToggleProps) {
  return (
    <Hint text={label}>
      <Toggle
        variant="outline"
        className="aria-pressed:border-primary/50 aria-pressed:text-primary"
        aria-label={label}
        pressed={isOn}
        onPressedChange={onChange}
      >
        {children}
      </Toggle>
    </Hint>
  )
}
