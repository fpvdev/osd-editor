import { StyleSelect, type StyleFieldProps } from '@/components/style-select'
import { HORIZON_TASK } from '@/lib/edit/ask-ai'
import { horizonDrawing, HORIZONS, type HorizonId, type HorizonStyle } from '@/lib/edit/horizons'

const GLYPH_CENTERS = [-12, 12]

function HorizonSample({ style }: { style: HorizonStyle }) {
  const { bars, thickness, dots, radius } = horizonDrawing(style)
  return (
    <svg aria-hidden viewBox="-24 -8 48 16" className="size-auto h-3 max-w-full fill-current">
      {GLYPH_CENTERS.map((center) => (
        <g key={center} transform={`translate(${center})`}>
          {bars.map(([from, to], i) => (
            <rect key={i} x={from} y={-thickness / 2} width={to - from} height={thickness} />
          ))}
          {dots.map((position, i) => (
            <circle key={i} cx={position} r={radius} />
          ))}
        </g>
      ))}
    </svg>
  )
}

const OPTIONS = (Object.keys(HORIZONS) as HorizonId[]).map((id) => ({
  id,
  label: HORIZONS[id].label,
}))

export function HorizonSelect(props: StyleFieldProps<HorizonStyle>) {
  return (
    <StyleSelect
      label="Horizon"
      task={HORIZON_TASK}
      options={OPTIONS}
      sample={(style) => <HorizonSample style={style} />}
      className="grid-cols-6"
      customClassName="grid-cols-7 gap-1.5"
      {...props}
    />
  )
}
