import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface ChoiceSelectProps<T extends string> {
  label: string
  options: readonly { id: T; label: string; isDisabled?: boolean }[]
  value: T | undefined
  placeholder?: string
  className?: string
  onChange: (value: T) => void
}

export function ChoiceSelect<T extends string>(props: ChoiceSelectProps<T>) {
  const { label, options, value, placeholder, className, onChange } = props

  return (
    <Select value={value ?? ''} onValueChange={(next) => next && onChange(next as T)}>
      <SelectTrigger aria-label={label} title={label} className={className}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.id} value={option.id} disabled={option.isDisabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
