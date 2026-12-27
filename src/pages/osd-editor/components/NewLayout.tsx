import { PlusIcon } from 'lucide-react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Button } from '@/components/ui/button'
import { OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

import { useNewGoggles } from '../hooks/useGoggles'
import { useStoredChoice } from '../hooks/useStoredChoice'

interface NewLayoutProps {
  /** Called with the text of the new layout. */
  onCreate: (source: string) => void
}

function NewLayoutGoggles({ firmware, onCreate }: NewLayoutProps & { firmware: Firmware }) {
  const { createSource, goggles: gogglesOptions, defaultGoggles } = OSD_FIRMWARES[firmware]
  const [goggles, setGoggles] = useNewGoggles(firmware, gogglesOptions, defaultGoggles)

  return (
    <>
      <ChoiceSelect
        label="Goggles"
        options={gogglesOptions.options}
        value={goggles}
        onChange={setGoggles}
      />
      <Button
        onClick={() => {
          setGoggles(goggles)
          onCreate(createSource(goggles))
        }}
      >
        <PlusIcon />
        Create a layout
      </Button>
    </>
  )
}

/** Starts a layout with the defaults of a firmware. */
export function NewLayout({ onCreate }: NewLayoutProps) {
  const [firmware, setFirmware] = useStoredChoice('new-firmware', FIRMWARES, 'ardupilot')

  return (
    <div className="space-y-3 border-t pt-6">
      <p className="text-sm text-muted-foreground">No file to start from?</p>
      <div className="flex flex-wrap items-center gap-3">
        <ChoiceSelect
          label="Firmware"
          options={FIRMWARES}
          value={firmware}
          onChange={setFirmware}
        />
        <NewLayoutGoggles key={firmware} firmware={firmware} onCreate={onCreate} />
      </div>
    </div>
  )
}
