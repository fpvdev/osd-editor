import { useMemo } from 'react'

import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { FlightControllerState } from '@/hooks/useFlightController'
import { createTarget, type ImportedScreens } from '@/lib/osd/importScreens'
import type { OsdModel } from '@/lib/osd/model'
import { firmwareLabel } from '@/lib/symbols'
import type { Values } from '@/lib/values'

import { ImportScreens } from './ImportScreens'
import { SourceDialog } from './SourceDialog'

interface ImportDialogProps {
  device: FlightControllerState
  /** The layout that gets the screens. */
  model: OsdModel
  values: Values
  goggles: string
  onImport: (imported: ImportedScreens) => void
  onClose: () => void
}

/** Takes screens from another layout into the open one. */
export function ImportDialog(props: ImportDialogProps) {
  const { device, model, values, goggles, onImport, onClose } = props
  const target = useMemo(() => createTarget(model, values, goggles), [model, values, goggles])

  return (
    <SourceDialog
      device={device}
      title="Import screens"
      description="Take the screens of another layout. Screens for another firmware or other goggles are converted."
      onClose={onClose}
    >
      {(source, onBack) => (
        <>
          <DialogHeader>
            <DialogTitle className="pr-6 break-all">Import from {source.name}</DialogTitle>
            <DialogDescription>
              Choose what to put on the screens of this {firmwareLabel(model.firmware)} layout.
            </DialogDescription>
          </DialogHeader>
          <ImportScreens source={source} target={target} onImport={onImport} onBack={onBack} />
        </>
      )}
    </SourceDialog>
  )
}
