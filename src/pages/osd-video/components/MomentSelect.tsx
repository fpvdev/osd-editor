import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Flight } from '@/lib/ardupilot/log/readers/flights'
import { formatTime } from '@/lib/time'

const LABEL = 'What happens in this frame'

const momentsOf = ({ armed, takeoff, disarmed }: Flight) =>
  [
    { label: 'The motors are armed', time: armed },
    { label: 'The aircraft takes off', time: takeoff },
    { label: 'The motors are disarmed', time: disarmed },
  ].flatMap(({ label, time }) => (time === null ? [] : [{ label, time }]))

interface MomentSelectProps {
  flights: Flight[]
  /** Gets the time of the log. */
  onChoose: (time: number) => void
}

/** Matches the shown frame with a moment that is easy to recognize. */
export function MomentSelect({ flights, onChoose }: MomentSelectProps) {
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
            {momentsOf(flight).map(({ label, time }) => (
              <SelectItem key={label} value={String(time)}>
                {label}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
