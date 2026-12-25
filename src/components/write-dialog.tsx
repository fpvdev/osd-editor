import { useState, type ReactNode } from 'react'
import { CheckIcon, UsbIcon } from 'lucide-react'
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
import { toSource, type ParamChange } from '@/lib/ardupilot/device'
import type { Params } from '@/lib/ardupilot/params'
import { cleanName, download } from '@/lib/export'

interface WriteDialogProps {
  device: FlightControllerState
  /** The name of the backup file starts with it. */
  name: string
  description: string
  /** What the button writes. */
  changes: ParamChange[]
  /** The flight controller has everything already. */
  isMatching: boolean
  matchingText: string
  isBackedUp: (name: string) => boolean
  needsRestart: (name: string) => boolean
  /** The dialog does not report these failures, because the children show them. */
  skipped?: ReadonlySet<string>
  /** Shown while a flight controller is connected. */
  children: ReactNode
  /** Gets the confirmed values, also when a part of them has failed. */
  onConfirmed?: (written: Params) => void
  onWritten: () => void
  onClose: () => void
}

/** Connects a flight controller, writes the changes and shows the result. */
export function WriteDialog(props: WriteDialogProps) {
  const { device, name, description, changes, isMatching, matchingText, children } = props
  const { isBackedUp, needsRestart, skipped, onConfirmed, onWritten, onClose } = props
  const { status, progress, params, error, result, isBusy } = device
  const [hasBackup, setHasBackup] = useState(false)
  const [hasWritten, setHasWritten] = useState(false)

  const written = (hasWritten && result?.written) || 0
  const failures = hasWritten
    ? (result?.failures.filter((failure) => !skipped?.has(failure.name)) ?? [])
    : []
  const isDone =
    status === 'ready' &&
    (isMatching || (written > 0 && changes.length === 0 && failures.length === 0))
  const writtenText = `${written} ${written === 1 ? 'parameter' : 'parameters'} written`
  const restartText = 'Restart the flight controller to apply all changes.'

  const write = async () => {
    setHasWritten(true)
    if (hasBackup && params) {
      const text = toSource([...params].filter(([name]) => isBackedUp(name)))
      download(new TextEncoder().encode(text), `${cleanName(name)}_backup.param`, 'text/plain')
    }
    if (await device.write(changes, needsRestart, onConfirmed)) onWritten()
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
            {description}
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
              {result?.needsRestart
                ? restartText
                : isMatching
                  ? matchingText
                  : 'You did not select the rest.'}
            </p>
          </div>
        )}
        {!isDone && written > 0 && <p>{writtenText}.</p>}
        {!isDone && result?.needsRestart && <p>{restartText}</p>}
        {failures.length > 0 && (
          <p className="text-pretty text-destructive">
            Not accepted: {failures.map((failure) => failure.name).join(', ')}.
          </p>
        )}
        {status === 'ready' && children}
        {status === 'ready' && !isDone && (
          <CheckField checked={hasBackup} onChange={setHasBackup}>
            Save a backup to a file
          </CheckField>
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
                  variant={isDone ? 'default' : 'outline'}
                  onClick={() => void device.restart()}
                >
                  Restart
                </Button>
              )}
              {status === 'ready' && !isDone && (
                <Button disabled={changes.length === 0} onClick={() => void write()}>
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
