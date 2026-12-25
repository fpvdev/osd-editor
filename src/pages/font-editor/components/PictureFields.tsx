import type { ReactNode } from 'react'

import { CheckField, ColorField, EffectField, SliderField } from '@/components/Fields'
import { Input } from '@/components/ui/input'
import type { PictureArea, PictureSource, PictureStyle } from '@/lib/edit/picture'
import { formatPercent } from '@/lib/utils'

const MAX_COLUMNS = 24
const MAX_ROWS = 8

interface CountFieldProps {
  label: string
  value: number
  max: number
  onChange: (value: number) => void
}

function CountField({ label, value, max, onChange }: CountFieldProps) {
  const change = (text: string) =>
    onChange(Math.min(max, Math.max(1, Math.round(Number(text)) || 1)))

  return (
    <label className="space-y-1.5 text-sm">
      <span>{label}</span>
      <Input
        type="number"
        min={1}
        max={max}
        value={value}
        onFocus={(event) => event.target.select()}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  )
}

interface PictureFieldsProps {
  kind?: PictureSource['kind']
  style: PictureStyle
  area: PictureArea
  onChange: (patch: Partial<PictureStyle>) => void
  onResize: (size: Partial<PictureArea>) => void
  /** Shown above the size in glyphs. */
  children: ReactNode
}

/** Places and colors a picture that replaces one or more glyphs. */
export function PictureFields(props: PictureFieldsProps) {
  const { kind, style, area, onChange, onResize, children } = props

  return (
    <>
      <SliderField
        label="Size"
        value={style.scale}
        min={0.1}
        max={3}
        step={0.05}
        format={formatPercent}
        onChange={(scale) => onChange({ scale })}
      />
      <SliderField
        label="Horizontal position"
        value={style.offsetX}
        min={-12 * area.columns}
        max={12 * area.columns}
        step={0.5}
        onChange={(offsetX) => onChange({ offsetX })}
      />
      <SliderField
        label="Vertical position"
        value={style.offsetY}
        min={-18 * area.rows}
        max={18 * area.rows}
        step={0.5}
        onChange={(offsetY) => onChange({ offsetY })}
      />
      <EffectField value={style.effect} onChange={(effect) => onChange({ effect })} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {kind === 'image' && (
          <CheckField
            checked={style.color !== null}
            onChange={(checked) => onChange({ color: checked ? '#ffffff' : null })}
          >
            Recolor
          </CheckField>
        )}
        {style.color !== null && (
          <ColorField
            isSmall
            label="Color"
            value={style.color}
            onChange={(color) => onChange({ color })}
          />
        )}
      </div>
      {children}
      <div className="flex items-end gap-2">
        <CountField
          label="Glyphs across"
          value={area.columns}
          max={MAX_COLUMNS}
          onChange={(columns) => onResize({ columns })}
        />
        <CountField
          label="Glyphs down"
          value={area.rows}
          max={MAX_ROWS}
          onChange={(rows) => onResize({ rows })}
        />
      </div>
    </>
  )
}
