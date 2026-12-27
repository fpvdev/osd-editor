import { ArrowRightLeftIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { FlightControllerState } from '@/hooks/useFlightController'
import { OSD_FIRMWARES } from '@/lib/osd/firmwares'
import { createTarget, type ImportedScreens, type ImportSource } from '@/lib/osd/importScreens'
import { firmwareLabel, type Firmware } from '@/lib/symbols'

import { useNewGoggles } from '../hooks/useGoggles'

import { FirmwareTabs } from './FirmwareTabs'
import { ImportScreens } from './ImportScreens'
import { SourceDialog } from './SourceDialog'

/** What a layout is most likely converted to. */
const USUAL_TARGETS: Record<Firmware, Firmware> = {
  ardupilot: 'inav',
  inav: 'ardupilot',
  betaflight: 'inav',
}

/** The name of the source with its new firmware. */
function convertedName({ name, model }: ImportSource, firmware: Firmware) {
  const label = ` ${firmwareLabel(model.firmware)}`
  const base = name.replace(/\.(param|params|parm|txt)$/i, '')

  return `${base.endsWith(label) ? base.slice(0, -label.length) : base} ${firmwareLabel(firmware)}`
}

interface ConvertProps {
  /** Called with the name and the text of the new layout. */
  onCreate: (name: string, source: string) => void
}

interface ConvertScreensProps extends ConvertProps {
  source: ImportSource
  firmware: Firmware
  onBack: () => void
}

/** Fills a new layout of the firmware with the screens of the source. */
function ConvertScreens({ source, firmware, onCreate, onBack }: ConvertScreensProps) {
  const { createSource, createModel, format, goggles, defaultGoggles } = OSD_FIRMWARES[firmware]
  const { options, chosen, choose } = useNewGoggles(firmware, goggles, defaultGoggles)

  const { text, target } = useMemo(() => {
    const text = createSource(chosen)

    return { text, target: createTarget(createModel(text), format.parse(text), chosen) }
  }, [createSource, createModel, format, chosen])

  const create = ({ changes }: ImportedScreens) => {
    choose(chosen)

    onCreate(convertedName(source, firmware), format.write(text, new Map(changes)))
  }

  return (
    <>
      <ChoiceSelect
        label="Goggles"
        className="w-full"
        options={options}
        value={chosen}
        onChange={choose}
      />
      <ImportScreens source={source} target={target} isNew onImport={create} onBack={onBack} />
    </>
  )
}

function ConvertTo({ source, ...props }: Omit<ConvertScreensProps, 'firmware'>) {
  const [firmware, setFirmware] = useState(USUAL_TARGETS[source.model.firmware])

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-6 break-all">Convert {source.name}</DialogTitle>
        <DialogDescription>
          Choose what this {firmwareLabel(source.model.firmware)} layout becomes. The original stays
          as it is.
        </DialogDescription>
      </DialogHeader>
      <FirmwareTabs value={firmware} onChange={setFirmware} />
      <ConvertScreens key={firmware} {...props} source={source} firmware={firmware} />
    </>
  )
}

/** Makes a new layout for another firmware or other goggles from an existing one. */
export function ConvertLayout({
  device,
  onCreate,
}: ConvertProps & { device: FlightControllerState }) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <Button variant="outline" size="lg" onClick={() => setIsOpen(true)}>
        <ArrowRightLeftIcon />
        Convert a layout
      </Button>
      {isOpen && (
        <SourceDialog
          device={device}
          title="Convert a layout"
          description="Move your screens between ArduPilot, INAV and Betaflight, or to other goggles. Which layout do you want to convert?"
          onClose={() => setIsOpen(false)}
        >
          {(source, onBack) => <ConvertTo source={source} onCreate={onCreate} onBack={onBack} />}
        </SourceDialog>
      )}
    </>
  )
}
