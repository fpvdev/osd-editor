import { useMemo } from 'react'
import { ChangeList } from '@/components/change-list'
import { WriteDialog } from '@/components/write-dialog'
import type { FlightControllerState } from '@/hooks/use-flight-controller'
import { compareOsd, needsRestart } from '@/lib/ardupilot/device'
import { isOsdParam } from '@/lib/ardupilot/file'
import { ELEMENT_LABELS } from '@/lib/ardupilot/labels'
import type { Params } from '@/lib/ardupilot/params'

interface FlightControllerDialogProps {
  device: FlightControllerState
  name: string
  layout: Params
  onWritten: () => void
  onClose: () => void
}

export function FlightControllerDialog(props: FlightControllerDialogProps) {
  const { device, name, layout, onWritten, onClose } = props
  const { params } = device
  const { changes, unsupported } = useMemo(
    () => (params ? compareOsd(params, layout) : { changes: [], unsupported: [] }),
    [params, layout],
  )

  return (
    <WriteDialog
      device={device}
      name={name}
      description="Only the OSD parameters that are different are written. The flight controller confirms each of them."
      changes={changes}
      isMatching={changes.length === 0}
      matchingText="The flight controller has this layout."
      isBackedUp={isOsdParam}
      needsRestart={needsRestart}
      onWritten={onWritten}
      onClose={onClose}
    >
      {changes.length > 0 && <ChangeList changes={changes} />}
      {unsupported.length > 0 && (
        <p className="text-pretty text-muted-foreground">
          Not in the firmware of this flight controller:{' '}
          {unsupported.map((id) => ELEMENT_LABELS[id].toLowerCase()).join(', ')}.
        </p>
      )}
    </WriteDialog>
  )
}
