import { useMemo, useState } from 'react'
import { CheckIcon, UsbIcon } from 'lucide-react'
import { ChangeList } from '@/components/change-list'
import { CheckField } from '@/components/fields'
import { ProgressLine } from '@/components/progress-line'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { STATUS_LABELS, type FlightControllerState } from '@/hooks/use-flight-controller'
import { compareOsd, osdParams, toSource } from '@/lib/ardupilot/device'
import { ELEMENT_LABELS } from '@/lib/ardupilot/labels'
import type { Params } from '@/lib/ardupilot/params'
import { cleanName, download } from '@/lib/export'

interface FlightControllerDialogProps {
  device: FlightControllerState
  name: string
  layout: Params
  onWritten: () => void
  onClose: () => void
}

export function FlightControllerDialog(props: FlightControllerDialogProps) {
  const { device, name, layout, onWritten, onClose } = props
  const { status, progress, params, error, result, isBusy } = device
  const [hasBackup, setHasBackup] = useState(false)
  const [hasWritten, setHasWritten] = useState(false)
  const { changes, unsupported } = useMemo(
    () => (params ? compareOsd(params, layout) : { changes: [], unsupported: [] }),
    [params, layout],
  )

  const isDone = status === 'ready' && changes.length === 0
  const written = (hasWritten && result?.written) || 0
  const writtenText = `${written} ${written === 1 ? 'parameter' : 'parameters'} written`
  const restartText = 'Restart the flight controller to apply all changes.'

  const write = async () => {
    setHasWritten(true)
    if (hasBackup && params) {
      const text = toSource(osdParams(params))
      download(new TextEncoder().encode(text), `${cleanName(name)}_backup.param`, 'text/plain')
    }
    if (await device.write(layout)) onWritten()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isBusy && onClose()}>
      <DialogContent
        showCloseButton={!isBusy}
        className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>Write to the flight controller</DialogTitle>
          <DialogDescription className={isDone ? 'sr-only' : undefined}>
            Only the OSD parameters that are different are written. The flight controller confirms
            each of them.
          </DialogDescription>
        </DialogHeader>

        {error && <p className="text-destructive">{error}</p>}
        {status === 'off' && (
          <p className="text-pretty text-muted-foreground">
            Connect the flight controller with a USB cable. Close Mission Planner, QGroundControl
            and other programs that use its port.
          </p>
        )}
        {status !== 'off' && status !== 'ready' && (
          <ProgressLine label={STATUS_LABELS[status]} value={progress} />
        )}
        {isDone && (
          <div role="status" className="flex flex-col items-center gap-1 py-4 text-center">
            <span className="mb-3 flex size-12 animate-in items-center justify-center rounded-full bg-primary/15 text-primary duration-300 fade-in zoom-in-50">
              <CheckIcon className="size-6" strokeWidth={2.5} />
            </span>
            <p className="text-base font-medium">{written > 0 ? writtenText : 'Up to date'}</p>
            <p className="text-muted-foreground">
              {result?.needsRestart ? restartText : 'The flight controller has this layout.'}
            </p>
          </div>
        )}
        {!isDone && written > 0 && <p>{writtenText}.</p>}
        {!isDone && result?.needsRestart && <p>{restartText}</p>}
        {result && hasWritten && result.failures.length > 0 && (
          <p className="text-pretty text-destructive">
            Not accepted: {result.failures.map((failure) => failure.name).join(', ')}.
          </p>
        )}
        {status === 'ready' && (
          <>
            {changes.length > 0 && <ChangeList changes={changes} />}
            {unsupported.length > 0 && (
              <p className="text-pretty text-muted-foreground">
                Not in the firmware of this flight controller:{' '}
                {unsupported.map((id) => ELEMENT_LABELS[id].toLowerCase()).join(', ')}.
              </p>
            )}
            {changes.length > 0 && (
              <CheckField checked={hasBackup} onChange={setHasBackup}>
                Save a backup to a file
              </CheckField>
            )}
          </>
        )}

        <DialogFooter>
          {isBusy ? (
            <Button variant="outline" onClick={device.cancel}>
              Cancel
            </Button>
          ) : (
            <>
              <Button
                variant={isDone && !result?.needsRestart ? 'default' : 'outline'}
                onClick={onClose}
              >
                {isDone ? 'Done' : 'Close'}
              </Button>
              {status === 'off' && (
                <Button onClick={() => void device.connect()}>
                  <UsbIcon />
                  Connect
                </Button>
              )}
              {status === 'ready' && result?.needsRestart && (
                <Button
                  variant={changes.length > 0 ? 'outline' : 'default'}
                  onClick={() => void device.restart()}
                >
                  Restart
                </Button>
              )}
              {status === 'ready' && changes.length > 0 && (
                <Button onClick={() => void write()}>
                  Write {changes.length} {changes.length === 1 ? 'parameter' : 'parameters'}
                </Button>
              )}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
