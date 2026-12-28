import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { FlightLog } from '@/lib/log/flightLog'
import type { Flight } from '@/lib/log/flights'
import { formatTime } from '@/lib/time'

const LABEL = 'What happens in this frame'

/** Shorter modes only flash between two others. In seconds. */
const SHORTEST_MODE = 1

export type FlightMoments = Pick<FlightLog, 'flights' | 'modes' | 'waypoints'>

function momentsOf({ armed, takeoff, disarmed }: Flight, { modes, waypoints }: FlightMoments) {
  const changes = [
    ...modes
      .filter(({ from, to }) => to - from >= SHORTEST_MODE)
      .map(({ name, from }) => ({ label: `Mode ${name}`, time: from })),
    ...waypoints.map(({ number, time }) => ({
      label: `To waypoint ${number}`,
      time,
    })),
  ].filter(({ time }) => time > armed && time < disarmed)

  return [
    { label: 'Armed', time: armed },
    ...(takeoff === null ? [] : [{ label: 'Takeoff', time: takeoff }]),
    ...changes,
    { label: 'Disarmed', time: disarmed },
  ].toSorted((a, b) => a.time - b.time)
}

interface MomentSelectProps {
  log: FlightMoments
  /** Gets the time of the log. */
  onChoose: (time: number) => void
}

/** Matches the shown frame with a moment that is easy to recognize. */
export function MomentSelect({ log, onChoose }: MomentSelectProps) {
  const { flights } = log

  return (
    <Select value="" onValueChange={(time) => time && onChoose(Number(time))}>
      <SelectTrigger aria-label={LABEL}>
        <SelectValue placeholder="In this frame…" />
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {flights.map((flight, i) => (
          <SelectGroup key={flight.armed}>
            <SelectLabel>
              {flights.length > 1 ? `Flight ${i + 1}` : 'Flight'},{' '}
              {formatTime(flight.disarmed - flight.armed)} long
            </SelectLabel>
            {momentsOf(flight, log).map(({ label, time }) => (
              <SelectItem
                key={`${label} ${time}`}
                value={String(time)}
                className="pr-2 *:[span]:last:flex-1"
              >
                {label}
                <span className="ml-auto pl-4 text-xs text-muted-foreground tabular-nums">
                  {formatTime(time - flight.armed)}
                </span>
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
