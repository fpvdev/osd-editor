import { PlusIcon } from 'lucide-react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

import { useNewGoggles } from '../hooks/useGoggles'
import { useStoredChoice } from '../hooks/useStoredChoice'

interface NewLayoutProps {
  /** Called with the text of the new layout. */
  onCreate: (source: string) => void
}

function NewLayoutGoggles({ firmware, onCreate }: NewLayoutProps & { firmware: Firmware }) {
  const { createSource, goggles, defaultGoggles } = OSD_FIRMWARES[firmware]
  const { options, chosen, choose } = useNewGoggles(firmware, goggles, defaultGoggles)

  return (
    <div className="flex gap-3 max-sm:flex-col">
      <ChoiceSelect
        label="Goggles"
        className="min-w-0 max-sm:w-full sm:flex-1"
        options={options}
        value={chosen}
        onChange={choose}
      />
      <Button
        onClick={() => {
          choose(chosen)
          onCreate(createSource(chosen))
        }}
      >
        <PlusIcon />
        Create a layout
      </Button>
    </div>
  )
}

/** Starts a layout with the defaults of a firmware. */
export function NewLayout({ onCreate }: NewLayoutProps) {
  const [firmware, setFirmware] = useStoredChoice('new-firmware', FIRMWARES, 'ardupilot')

  return (
    <section className="space-y-3 border-t pt-6">
      <h2 className="text-sm font-medium">New layout</h2>
      <Tabs value={firmware} onValueChange={(value) => setFirmware(value as Firmware)}>
        <TabsList aria-label="Firmware" className="w-full">
          {FIRMWARES.map(({ id, label }) => (
            <TabsTrigger key={id} value={id}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <NewLayoutGoggles key={firmware} firmware={firmware} onCreate={onCreate} />
    </section>
  )
}
