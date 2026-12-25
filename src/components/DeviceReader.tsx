import { UsbIcon } from 'lucide-react'

import { ProgressLine } from '@/components/ProgressLine'
import { Button } from '@/components/ui/button'
import {
  canConnect,
  STATUS_LABELS,
  type DeviceParams,
  type FlightControllerState,
} from '@/hooks/useFlightController'

interface DeviceReaderProps {
  device: FlightControllerState
  onStart?: () => void
  onRead: (read: DeviceParams) => void
}

/** The button that reads the parameters of a flight controller, with the progress and errors. */
export function DeviceReader({ device, onStart, onRead }: DeviceReaderProps) {
  const read = async () => {
    onStart?.()
    const params = await device.connect()

    if (params) {
      onRead(params)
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
