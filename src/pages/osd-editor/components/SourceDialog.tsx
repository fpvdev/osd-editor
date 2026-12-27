import { useState, type ReactNode } from 'react'

import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { FlightControllerState } from '@/hooks/useFlightController'
import type { ImportSource } from '@/lib/osd/importScreens'

import { ImportSources } from './ImportSources'

interface SourceDialogProps {
  device: FlightControllerState
  title: string
  description: string
  onClose: () => void
  /** Shows what to do with the chosen layout. */
  children: (source: ImportSource, onBack: () => void) => ReactNode
}

/** Asks for a layout, and then what to take from it. */
export function SourceDialog(props: SourceDialogProps) {
  const { device, title, description, onClose, children } = props
  const [source, setSource] = useState<ImportSource | null>(null)

  return (
    <Dialog open onOpenChange={(open) => !open && !device.isBusy && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        {source ? (
          children(source, () => setSource(null))
        ) : (
          <ImportSources
            device={device}
            title={title}
            description={description}
            onChoose={setSource}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
