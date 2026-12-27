import { useMemo } from 'react'

import { ChangeList } from '@/components/ChangeList'
import { WriteDialog } from '@/components/WriteDialog'
import type { FlightControllerState } from '@/hooks/useFlightController'
import { needsRestart } from '@/lib/ardupilot/device'
import type { Reading } from '@/lib/device/reading'
import type { OsdModel } from '@/lib/osd/model'
import type { Values } from '@/lib/values'

interface FlightControllerDialogProps {
  device: FlightControllerState
  model: OsdModel
  name: string
  layout: Values
  onWritten: () => void
  onClose: () => void
}

export function FlightControllerDialog(props: FlightControllerDialogProps) {
  const { device, model, name, layout, onWritten, onClose } = props
  const { params } = device
  const isArdupilot = model.firmware === 'ardupilot'

  const { changes, unsupported } = useMemo(
    () => (params ? model.compareDevice(params, layout) : { changes: [], unsupported: [] }),
    [model, params, layout],
  )

  const listed = changes.map(({ name: changed, from, to }) => ({
    ...model.describe(changed, to),
    from: from === undefined ? undefined : model.describe(changed, from).value,
    to: model.describe(changed, to).value,
  }))

  const backup = {
    extension: isArdupilot ? 'param' : 'txt',
    text: ({ source }: Reading) => model.format.write(source, new Map(), model.isOsdSetting),
  }

  return (
    <WriteDialog
      device={device}
      firmware={model.firmware}
      name={name}
      description={
        isArdupilot
          ? 'Only the OSD parameters that are different are written. The flight controller confirms each of them.'
          : 'Only the OSD settings that are different are written. The flight controller restarts to save them, and then they are checked.'
      }
      changes={changes}
      isMatching={changes.length === 0}
      matchingText="The flight controller has this layout."
      backup={backup}
      needsRestart={needsRestart}
      onWritten={onWritten}
      onClose={onClose}
    >
      {changes.length > 0 && <ChangeList changes={listed} />}
      {unsupported.length > 0 && (
        <p className="text-pretty text-muted-foreground">
          Not in the firmware of this flight controller:{' '}
          {unsupported.map((label) => label.toLowerCase()).join(', ')}.
        </p>
      )}
    </WriteDialog>
  )
}
