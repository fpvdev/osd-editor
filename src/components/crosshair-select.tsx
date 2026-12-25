import { StyleSelect, type StyleFieldProps } from '@/components/style-select'
import { CROSSHAIR_TASK } from '@/lib/edit/ask-ai'
import {
  CROSSHAIRS,
  crosshairDrawing,
  type CrosshairId,
  type CrosshairStyle,
} from '@/lib/edit/crosshairs'

function CrosshairSample({ style }: { style: CrosshairStyle }) {
  const { lines, thickness, fill, dot } = crosshairDrawing(style)
  return (
    <svg aria-hidden viewBox="4 0 64 36" className="size-auto h-6 max-w-full max-sm:h-4 short:h-4">
      <path
        d={lines}
        fill="none"
        stroke="currentColor"
        strokeWidth={thickness}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d={fill} fill="currentColor" />
      <circle cx={36} cy={18} r={dot} fill="currentColor" />
    </svg>
  )
}

const OPTIONS = (Object.keys(CROSSHAIRS) as CrosshairId[]).map((id) => ({
  id,
  label: CROSSHAIRS[id].label,
}))

export function CrosshairSelect(props: StyleFieldProps<CrosshairStyle>) {
  return (
    <StyleSelect
      label="Crosshair"
      task={CROSSHAIR_TASK}
      options={OPTIONS}
      sample={(style) => <CrosshairSample style={style} />}
      className="grid-cols-4 max-sm:grid-cols-8 max-sm:gap-1.5 short:grid-cols-8 short:gap-1.5 **:data-[slot=toggle-group-item]:py-1"
      customClassName="grid-cols-5 max-sm:grid-cols-9 short:grid-cols-9"
      {...props}
    />
  )
}
