import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

interface FirmwareTabsProps {
  value: Firmware
  onChange: (firmware: Firmware) => void
}

export function FirmwareTabs({ value, onChange }: FirmwareTabsProps) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as Firmware)}>
      <TabsList aria-label="Firmware" className="w-full">
        {FIRMWARES.map(({ id, label }) => (
          <TabsTrigger key={id} value={id}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
