import type { ComponentProps } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'

export function SelectField<T extends string>(props: ComponentProps<typeof ChoiceSelect<T>>) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{props.label}</p>
      <ChoiceSelect {...props} className="w-full" />
    </div>
  )
}
