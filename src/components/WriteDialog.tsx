import { UsbIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { DonateNote } from '@/components/DonateNote'
import { CheckField } from '@/components/Fields'
import { ProgressLine } from '@/components/ProgressLine'
import { StatusIcon } from '@/components/StatusIcon'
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
import type { ParamChange, Reading } from '@/lib/device/reading'
import { download } from '@/lib/download'
import { cleanName } from '@/lib/export'
import type { Firmware } from '@/lib/symbols'
import type { Values } from '@/lib/values'

/** Programs that keep the port busy, and what the firmware calls its settings. */
const FIRMWARE_TEXTS: Record<Firmware, { programs: string; unit: string }> = {
  ardupilot: { programs: 'Mission Planner, QGroundControl', unit: 'parameter' },
  inav: { programs: 'INAV Configurator', unit: 'setting' },
  betaflight: { programs: 'Betaflight Configurator', unit: 'setting' },
}

const countOf = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`

interface WriteDialogProps {
  device: FlightControllerState
  firmware: Firmware
  /** The name of the backup file starts with it. */
  name: string
  description: string
  /** What the button writes. */
  changes: ParamChange[]
  /** The flight controller has everything already. */
  isMatching: boolean
  matchingText: string
  backup: { extension: string; text: (reading: Reading) => string }
  needsRestart: (name: string) => boolean
  /** The dialog does not report these failures, because the children show them. */
  skipped?: ReadonlySet<string>
  /** Shown while a flight controller is connected. */
  children: ReactNode
  /** Gets the confirmed values, also when a part of them has failed. */
  onConfirmed?: (written: Values) => void
  onWritten: () => void
  onClose: () => void
}

const RESTART_TEXT = 'Restart the flight controller to apply all changes.'

interface WriteResultProps {
  isDone: boolean
  written: number
  unit: string
  failures: string[]
  needsRestart: boolean
  doneText: string
}

function WriteResult(props: WriteResultProps) {
  const { isDone, written, unit, failures, needsRestart, doneText } = props
  const writtenText = `${countOf(written, unit)} written`

  return (
    <>
      {isDone ? (
        <div role="status" className="flex flex-col items-center gap-1 py-4 text-center">
          <StatusIcon status="done" />
          <p className="text-base font-medium">{written > 0 ? writtenText : 'Up to date'}</p>
          <p className="text-muted-foreground">{needsRestart ? RESTART_TEXT : doneText}</p>
          {written > 0 && <DonateNote className="mt-4" />}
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
  firmware: Firmware
  isDone: boolean
  /** How many values are written. */
  count: number
  onWrite: () => void
  onClose: () => void
}

function WriteActions(props: WriteActionsProps) {
  const { device, firmware, isDone, count, onWrite, onClose } = props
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
        <Button onClick={() => void device.connect([firmware])}>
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
          Write {countOf(count, FIRMWARE_TEXTS[firmware].unit)}
        </Button>
      )}
    </>
  )
}

/** Connects a flight controller, writes the changes and shows the result. */
export function WriteDialog(props: WriteDialogProps) {
  const { device, firmware, name, description, changes, isMatching, matchingText } = props
  const { backup, needsRestart, skipped, children, onConfirmed, onWritten } = props
  const { status, progress, reading, error, result, isBusy } = device
  const { programs, unit } = FIRMWARE_TEXTS[firmware]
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

    if (hasBackup && reading) {
      const fileName = `${cleanName(name)}_backup.${backup.extension}`

      download(new TextEncoder().encode(backup.text(reading)), fileName, 'text/plain')
    }

    if (await device.write(changes, needsRestart, onConfirmed)) {
      onWritten()
    }
  }

  const close = () => {
    device.release()
    props.onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isBusy && close()}>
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
            Connect the flight controller with a USB cable. Close {programs} and other programs that
            use its port.
          </p>
        )}
        {status !== 'off' && status !== 'ready' && (
          <ProgressLine label={STATUS_LABELS[status]} value={progress} />
        )}
        <WriteResult
          isDone={isDone}
          written={written}
          unit={unit}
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
            firmware={firmware}
            isDone={isDone}
            count={changes.length}
            onWrite={() => void write()}
            onClose={close}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
