import { ChoiceCards, type ChoiceCard } from '@/components/ChoiceCards'

import type { ContentId, SaveChoices } from '../hooks/useSaveChoices'

import { SelectField } from './SelectField'

const CONTENTS: ChoiceCard<ContentId>[] = [
  {
    id: 'video',
    label: 'Video with the OSD',
    note: 'Ready to watch and share',
    value: 'MP4',
  },
  {
    id: 'osd',
    label: 'Only the OSD',
    note: 'With a transparent background, to put it over the video in a video editor',
    value: 'MOV, ProRes 4444',
  },
]

interface SaveFieldsProps {
  choices: SaveChoices
  /** Without a video only the OSD can be saved. */
  hasVideo: boolean
}

export function SaveFields({ choices, hasVideo }: SaveFieldsProps) {
  const { size, frameRate, quality, codec, parts, time } = choices.fields

  return (
    <>
      {hasVideo && (
        <ChoiceCards
          label="What to save"
          cards={CONTENTS}
          selected={choices.content}
          onSelect={choices.setContent}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2 sm:*:last:odd:col-span-full">
        <SelectField label="Size" {...size} />
        {frameRate && <SelectField label="Frame rate" {...frameRate} />}
        {quality && <SelectField label="Quality" {...quality} />}
        {codec && <SelectField label="Codec" {...codec} />}
        {parts && <SelectField label="Parts" {...parts} />}
        {time && <SelectField label="Time" {...time} />}
      </div>
    </>
  )
}
