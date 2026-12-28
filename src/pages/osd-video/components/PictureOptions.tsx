import { CropIcon, Grid3x3Icon } from 'lucide-react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { Hint } from '@/components/Hint'
import { ViewToggle } from '@/components/ViewToggle'
import { Button } from '@/components/ui/button'

import type { ChosenTime } from '../hooks/useChosenTime'
import type { FrameChoice } from '../hooks/useFrameChoice'
import type { LogScreens } from '../hooks/useLogScreens'
import type { OsdOptions as Options } from '../hooks/useOsdOptions'

import { ChosenTimeFields } from './ChosenTimeFields'
import { OsdOptions } from './OsdOptions'

export interface PartChoice {
  label: string
  options: { id: string; label: string }[]
  value: string
  onChange: (id: string) => void
}

interface PictureOptionsProps {
  /** Chooses the shown clips. */
  parts: PartChoice | null
  /** Null without a video. */
  frame: FrameChoice | null
  options: Options
  screens: LogScreens
  hasGrid: boolean
  chosenTime: ChosenTime
  duration: number
  /** The log has the shown moment. */
  isInLog: boolean
  onGridChange: (hasGrid: boolean) => void
  onCrop: () => void
}

/** The row under the player. */
export function PictureOptions(props: PictureOptionsProps) {
  const { parts, frame, options, screens, hasGrid, chosenTime, duration, isInLog } = props
  const { onGridChange, onCrop } = props

  return (
    <div className="flex flex-wrap items-center gap-2">
      {parts && <ChoiceSelect {...parts} />}
      {frame && (
        <ChoiceSelect
          label="Frame"
          options={frame.frames}
          value={frame.id}
          onChange={(id) => (id === 'crop' ? onCrop() : frame.choose(id))}
        />
      )}
      {frame?.id === 'crop' && (
        <Hint text="Change the crop">
          <Button variant="outline" size="icon" aria-label="Change the crop" onClick={onCrop}>
            <CropIcon />
          </Button>
        </Hint>
      )}
      <OsdOptions options={options} />
      {screens.hasSeveral && (
        <ChoiceSelect
          label="Screen"
          options={screens.choices}
          value={screens.chosen}
          onChange={screens.choose}
        />
      )}
      <ViewToggle label="Grid" isOn={hasGrid} onChange={onGridChange}>
        <Grid3x3Icon />
      </ViewToggle>
      {chosenTime.isChosen && <ChosenTimeFields chosenTime={chosenTime} duration={duration} />}
      {!isInLog && (
        <span className="ml-auto text-sm text-amber-400">The log has nothing for this moment</span>
      )}
    </div>
  )
}
