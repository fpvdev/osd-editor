import { StyleSelect, type StyleFieldProps } from '@/components/style-select'
import { COMPASS_TASK } from '@/lib/edit/ask-ai'
import {
  COMPASS_LETTER_HEIGHT,
  compassDrawing,
  COMPASSES,
  type CompassId,
  type CompassStyle,
} from '@/lib/edit/compasses'

const CAP_RATIO = 0.7

function CompassSample({ style }: { style: CompassStyle }) {
  const { line, middle, point, baseline } = compassDrawing(style)
  return (
    <svg aria-hidden viewBox="4 0 64 36" className="size-auto h-5 max-w-full fill-current">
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
}))

export function CompassSelect(props: StyleFieldProps<CompassStyle>) {
  return (
    <StyleSelect
      label="Compass"
      task={COMPASS_TASK}
      options={OPTIONS}
      sample={(style) => <CompassSample style={style} />}
      className="grid-cols-6 **:data-[slot=toggle-group-item]:py-1"
      customClassName="grid-cols-7 gap-1.5"
      {...props}
    />
  )
}
