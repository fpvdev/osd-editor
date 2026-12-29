import { CropIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { GuideToggles, type Guides } from '@/components/GuideToggles'
import { Hint } from '@/components/Hint'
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
  /** Null for a recorded OSD, which is not drawn from a log. */
  screens: LogScreens | null
  guides: Guides
  chosenTime: ChosenTime
  duration: number
  /** Tells that there is no OSD for the shown moment. */
  emptyNote: string | null
  /** Opens the time shift. */
  timeButton: ReactNode
  onCrop: () => void
}

/** The row under the player. */
export function PictureOptions(props: PictureOptionsProps) {
  const { parts, frame, options, screens, guides, chosenTime, duration } = props
  const { emptyNote, timeButton, onCrop } = props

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
      <OsdOptions options={options} isRecorded={screens === null} />
      {screens?.hasSeveral && (
        <ChoiceSelect
          label="Screen"
          options={screens.choices}
          value={screens.chosen}
          onChange={screens.choose}
        />
      )}
      <GuideToggles guides={guides} />
      {chosenTime.isChosen && <ChosenTimeFields chosenTime={chosenTime} duration={duration} />}
      <div className="ml-auto flex items-center gap-3">
        {emptyNote && <span className="text-sm text-amber-400">{emptyNote}</span>}
        {timeButton}
      </div>
    </div>
  )
}
