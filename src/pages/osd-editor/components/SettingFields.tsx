import { useId } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { CheckField } from '@/components/Fields'
import { NumberField } from '@/components/NumberField'
import type { CheckSetting, ChoiceSetting, NumberSetting } from '@/lib/osd/model'
import type { Changes } from '@/lib/values'

interface FieldProps<Setting> {
  setting: Setting
  onApply: (changes: Changes, mergeKey?: string) => void
}

export function ChoiceSettingField({ setting, onApply }: FieldProps<ChoiceSetting>) {
  const { name, label, options, value, placeholder, note, change } = setting

  return (
    <div className="space-y-1.5">
      <p className="font-medium">{label}</p>
      <ChoiceSelect
        label={name}
        options={options}
        value={value}
        placeholder={placeholder}
        className="w-full"
        onChange={(next) => onApply(change(next))}
      />
      {note && <p className="text-xs text-pretty text-muted-foreground">{note}</p>}
    </div>
  )
}

export function NumberSettingField({ setting, onApply }: FieldProps<NumberSetting>) {
  const { name, label, change, ...field } = setting
  const id = useId()

  return (
    <div className="flex items-center justify-between gap-3" title={name}>
      <label htmlFor={id} className="text-muted-foreground">
        {label}
      </label>
      <NumberField
        {...field}
        id={id}
        label={label}
        className="w-20 text-right tabular-nums"
        onChange={(value) => onApply(change(value), name)}
      />
    </div>
  )
}

export function CheckSettingField({ setting, onApply }: FieldProps<CheckSetting>) {
  const { label, value, change } = setting

  return (
    <CheckField checked={value} onChange={(isOn) => onApply(change(isOn))}>
      {label}
    </CheckField>
  )
}
