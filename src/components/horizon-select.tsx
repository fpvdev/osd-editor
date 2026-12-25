import type { ReactNode } from 'react'
import { TileSelect } from '@/components/tile-select'
import { horizonDrawing, HORIZONS, type HorizonId } from '@/lib/edit/horizons'

const GLYPH_CENTERS = [-12, 12]

function HorizonSample({ id }: { id: HorizonId }) {
  const { bars, thickness, dots, radius } = horizonDrawing(id)
  return (
    <svg aria-hidden viewBox="-24 -8 48 16" className="size-auto h-3 fill-current">
      {GLYPH_CENTERS.map((center) => (
        <g key={center} transform={`translate(${center})`}>
          {bars.map(([from, to]) => (
            <rect key={from} x={from} y={-thickness / 2} width={to - from} height={thickness} />
          ))}
          {dots.map((position) => (
            <circle key={position} cx={position} r={radius} />
          ))}
        </g>
      ))}
    </svg>
  )
}

const OPTIONS = (Object.keys(HORIZONS) as HorizonId[]).map((id) => ({
  id,
  label: HORIZONS[id].label,
  content: <HorizonSample id={id} />,
}))

interface HorizonSelectProps {
  title?: ReactNode
  value: HorizonId | null
  onChange: (id: HorizonId) => void
}

export function HorizonSelect(props: HorizonSelectProps) {
  return <TileSelect label="Horizon" options={OPTIONS} className="grid-cols-6" {...props} />
}
