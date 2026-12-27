import { PlusIcon } from 'lucide-react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

import { useNewGoggles } from '../hooks/useGoggles'
import { useStoredChoice } from '../hooks/useStoredChoice'

import { FirmwareTabs } from './FirmwareTabs'

interface NewLayoutProps {
  /** Called with the text of the new layout. */
  onCreate: (source: string) => void
}

function NewLayoutGoggles({ firmware, onCreate }: NewLayoutProps & { firmware: Firmware }) {
  const { createSource, goggles, defaultGoggles } = OSD_FIRMWARES[firmware]
  const { options, chosen, choose } = useNewGoggles(firmware, goggles, defaultGoggles)

  return (
    <>
      <ChoiceSelect
        label="Goggles"
        className="w-full"
        options={options}
        value={chosen}
        onChange={choose}
      />
      <DialogFooter>
        <Button
          onClick={() => {
            choose(chosen)
            onCreate(createSource(chosen))
          }}
        >
          Create a layout
        </Button>
      </DialogFooter>
    </>
  )
}

/** Starts a layout with the defaults of a firmware. */
export function NewLayout({ onCreate }: NewLayoutProps) {
  const [firmware, setFirmware] = useStoredChoice('new-firmware', FIRMWARES, 'ardupilot')

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          <PlusIcon />
          New layout
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New layout</DialogTitle>
          <DialogDescription>
            Choose the firmware and your goggles. You start with the default screens.
          </DialogDescription>
        </DialogHeader>
        <FirmwareTabs value={firmware} onChange={setFirmware} />
        <NewLayoutGoggles key={firmware} firmware={firmware} onCreate={onCreate} />
      </DialogContent>
    </Dialog>
  )
}
