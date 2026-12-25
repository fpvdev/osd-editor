import type { ReactNode } from 'react'
import { TileSelect } from '@/components/tile-select'
import { COMPASS_LETTER_HEIGHT, COMPASSES, type CompassId } from '@/lib/edit/compasses'

const CAP_RATIO = 0.7

function CompassSample({ id }: { id: CompassId }) {
  const { line, middle, point, baseline } = COMPASSES[id]
  return (
    <svg aria-hidden viewBox="4 0 64 36" className="size-auto h-5 fill-current">
      <path d={middle} />
      <path d={point} transform="translate(24)" />
      <path d={line} transform="translate(48)" />
      <text
        x={36}
        y={baseline}
        textAnchor="middle"
        fontSize={COMPASS_LETTER_HEIGHT / CAP_RATIO}
        fontWeight={600}
      >
        N
      </text>
    </svg>
  )
}

const OPTIONS = (Object.keys(COMPASSES) as CompassId[]).map((id) => ({
  id,
  label: COMPASSES[id].label,
  content: <CompassSample id={id} />,
}))

interface CompassSelectProps {
  title?: ReactNode
  value: CompassId | null
  onChange: (id: CompassId) => void
}

export function CompassSelect(props: CompassSelectProps) {
  return (
    <TileSelect
      label="Compass"
      options={OPTIONS}
      className="grid-cols-6 **:data-[slot=toggle-group-item]:py-1"
      {...props}
    />
  )
}
