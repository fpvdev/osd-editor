import { UsbIcon } from 'lucide-react'

import { ProgressLine } from '@/components/ProgressLine'
import { Button } from '@/components/ui/button'
import { canConnect, STATUS_LABELS, type FlightControllerState } from '@/hooks/useFlightController'
import type { Reading } from '@/lib/device/reading'
import type { Firmware } from '@/lib/symbols'

interface DeviceReaderProps {
  device: FlightControllerState
  /** What the flight controller can run. */
  firmwares: readonly Firmware[]
  onStart?: () => void
  onRead: (reading: Reading) => void
}

/** The button that reads the settings of a flight controller, with the progress and errors. */
export function DeviceReader({ device, firmwares, onStart, onRead }: DeviceReaderProps) {
  const read = async () => {
    onStart?.()
    const reading = await device.connect(firmwares)

    if (reading) {
      device.release()
      onRead(reading)
    }
  }

  return (
    <div className="space-y-3">
      {device.status === 'off' || device.status === 'ready' ? (
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          disabled={!canConnect()}
          onClick={() => void read()}
        >
          <UsbIcon />
          Read from a flight controller
        </Button>
      ) : (
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <ProgressLine label={STATUS_LABELS[device.status]} value={device.progress} />
          </div>
          <Button variant="outline" size="sm" onClick={device.cancel}>
            Cancel
          </Button>
        </div>
      )}
      {device.error && <p className="text-sm text-pretty text-destructive">{device.error}</p>}
      {!canConnect() && (
        <p className="text-sm text-pretty text-muted-foreground">
          This browser cannot use USB. Open the page in Chrome, Edge or Firefox on a computer.
        </p>
      )}
    </div>
  )
}
