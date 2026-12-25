import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

interface FirmwareSelectProps {
  value: Firmware
  className?: string
  disabled?: boolean
  onChange: (firmware: Firmware) => void
}

export function FirmwareSelect({ value, className, disabled, onChange }: FirmwareSelectProps) {
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as Firmware)}>
      <SelectTrigger aria-label="Flight controller firmware" className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FIRMWARES.map(({ id, label }) => (
          <SelectItem key={id} value={id}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
