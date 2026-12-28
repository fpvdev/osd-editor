import { XIcon } from 'lucide-react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'

import { MIN_LENGTH, type ChosenTime } from '../hooks/useChosenTime'

import { TimeInput } from './TimeInput'

interface ChosenTimeFieldsProps {
  chosenTime: ChosenTime
  duration: number
}

/** The exact edges of the time that will be saved. */
export function ChosenTimeFields({ chosenTime, duration }: ChosenTimeFieldsProps) {
  const { range, move, reset } = chosenTime

  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
      Save
      <TimeInput
        label="Start of the saved time"
        value={range.from}
        min={0}
        max={range.to - MIN_LENGTH}
        className="w-20 text-center text-foreground"
        onChange={(time) => move('from', time)}
      />
      –
      <TimeInput
        label="End of the saved time"
        value={range.to}
        min={range.from + MIN_LENGTH}
        max={duration}
        className="w-20 text-center text-foreground"
        onChange={(time) => move('to', time)}
      />
      <Hint text="Save the whole time">
        <Button variant="ghost" size="icon-sm" aria-label="Save the whole time" onClick={reset}>
          <XIcon />
        </Button>
      </Hint>
    </div>
  )
}
