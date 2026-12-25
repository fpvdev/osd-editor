import type { ReactNode } from 'react'
import { TileSelect } from '@/components/tile-select'
import {
  CROSSHAIR_LINE,
  CROSSHAIRS,
  crosshairDrawing,
  type CrosshairId,
} from '@/lib/edit/crosshairs'

function CrosshairSample({ id }: { id: CrosshairId }) {
  const { lines, dot } = crosshairDrawing(id)
  return (
    <svg aria-hidden viewBox="4 0 64 36" className="size-auto h-6 max-sm:h-4 short:h-4">
      <path
        d={lines}
        fill="none"
        stroke="currentColor"
        strokeWidth={CROSSHAIR_LINE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={36} cy={18} r={dot ?? 0} fill="currentColor" />
    </svg>
  )
}

const OPTIONS = (Object.keys(CROSSHAIRS) as CrosshairId[]).map((id) => ({
  id,
  label: CROSSHAIRS[id].label,
  content: <CrosshairSample id={id} />,
}))

interface CrosshairSelectProps {
  title?: ReactNode
  value: CrosshairId | null
  onChange: (id: CrosshairId) => void
}

export function CrosshairSelect(props: CrosshairSelectProps) {
  return (
    <TileSelect
      label="Crosshair"
      options={OPTIONS}
      className="grid-cols-4 max-sm:grid-cols-8 max-sm:gap-1.5 short:grid-cols-8 short:gap-1.5 **:data-[slot=toggle-group-item]:py-1"
      {...props}
    />
  )
}
