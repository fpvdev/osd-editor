import { CheckIcon, UsbIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { CheckField } from '@/components/Fields'
import { ProgressLine } from '@/components/ProgressLine'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { STATUS_LABELS, type FlightControllerState } from '@/hooks/useFlightController'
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

const RESTART_TEXT = 'Restart the flight controller to apply all changes.'

interface WriteResultProps {
  isDone: boolean
  /** The number of parameters. */
  written: number
  failures: string[]
  needsRestart: boolean
  doneText: string
}

function WriteResult({ isDone, written, failures, needsRestart, doneText }: WriteResultProps) {
  const writtenText = `${written} ${written === 1 ? 'parameter' : 'parameters'} written`

  return (
    <>
      {isDone ? (
        <div role="status" className="flex flex-col items-center gap-1 py-4 text-center">
          <span className="mb-3 flex size-12 animate-in items-center justify-center rounded-full bg-primary/15 text-primary duration-300 fade-in zoom-in-50">
            <CheckIcon className="size-6" strokeWidth={2.5} />
          </span>
          <p className="text-base font-medium">{written > 0 ? writtenText : 'Up to date'}</p>
          <p className="text-muted-foreground">{needsRestart ? RESTART_TEXT : doneText}</p>
        </div>
      ) : (
        <>
          {written > 0 && <p>{writtenText}.</p>}
          {needsRestart && <p>{RESTART_TEXT}</p>}
        </>
      )}
      {failures.length > 0 && (
        <p className="text-pretty text-destructive">Not accepted: {failures.join(', ')}.</p>
      )}
    </>
  )
}

interface WriteActionsProps {
  device: FlightControllerState
  isDone: boolean
  /** The number of parameters to write. */
  count: number
  onWrite: () => void
  onClose: () => void
}

function WriteActions({ device, isDone, count, onWrite, onClose }: WriteActionsProps) {
  const { status, result, isBusy } = device

  if (isBusy) {
    return (
      <Button variant="outline" onClick={device.cancel}>
        Cancel
      </Button>
    )
  }

  const canRestart = status === 'ready' && result?.needsRestart

  return (
    <>
      <Button variant={isDone && !canRestart ? 'default' : 'outline'} onClick={onClose}>
        {isDone ? 'Done' : 'Close'}
      </Button>
      {status === 'off' && (
        <Button onClick={() => void device.connect()}>
          <UsbIcon />
          Connect
        </Button>
      )}
      {canRestart && (
        <Button variant={isDone ? 'default' : 'outline'} onClick={() => void device.restart()}>
          Restart
        </Button>
      )}
      {status === 'ready' && !isDone && (
        <Button disabled={count === 0} onClick={onWrite}>
          Write {count} {count === 1 ? 'parameter' : 'parameters'}
        </Button>
      )}
    </>
  )
}

/** Connects a flight controller, writes the changes and shows the result. */
export function WriteDialog(props: WriteDialogProps) {
  const { device, name, description, changes, isMatching, matchingText, children } = props
  const { isBackedUp, needsRestart, skipped, onConfirmed, onWritten, onClose } = props
  const { status, progress, params, error, result, isBusy } = device
  const [hasBackup, setHasBackup] = useState(false)
  const [hasWritten, setHasWritten] = useState(false)

  const written = (hasWritten && result?.written) || 0
  const failures = (hasWritten && result?.failures.map((failure) => failure.name)) || []
  const reported = failures.filter((param) => !skipped?.has(param))

  const isDone =
    status === 'ready' &&
    (isMatching || (written > 0 && changes.length === 0 && reported.length === 0))

  const write = async () => {
    setHasWritten(true)

    if (hasBackup && params) {
      const text = toSource([...params].filter(([param]) => isBackedUp(param)))

      download(new TextEncoder().encode(text), `${cleanName(name)}_backup.param`, 'text/plain')
    }

    if (await device.write(changes, needsRestart, onConfirmed)) {
      onWritten()
    }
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
        <WriteResult
          isDone={isDone}
          written={written}
          failures={reported}
          needsRestart={result?.needsRestart === true}
          doneText={isMatching ? matchingText : 'You did not select the rest.'}
        />
        {status === 'ready' && children}
        {status === 'ready' && !isDone && (
          <CheckField checked={hasBackup} onChange={setHasBackup}>
            Save a backup to a file
          </CheckField>
        )}

        <DialogFooter>
          <WriteActions
            device={device}
            isDone={isDone}
            count={changes.length}
            onWrite={() => void write()}
            onClose={onClose}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
