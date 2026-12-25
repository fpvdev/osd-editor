import { ColorField, EffectField, SliderField } from '@/components/Fields'
import type { TextDesign } from '@/lib/edit/design'
import { pageLabel, type Firmware } from '@/lib/symbols'
import { formatPercent } from '@/lib/utils'

type Style = TextDesign['style']

interface TextStyleFieldsProps {
  value: Style
  onChange: (style: Style) => void
  firmware: Firmware
  /** Number of pages when each has a color of its own. */
  colorPages: number | null
  /** The pages to choose a color for. */
  shownPages: number[]
}

export function TextStyleFields(props: TextStyleFieldsProps) {
  const { value, onChange, firmware, colorPages, shownPages } = props
  const update = (patch: Partial<Style>) => onChange({ ...value, ...patch })

  const setColor = (page: number, color: string) =>
    update({ colors: value.colors.with(page, color) })

  return (
    <>
      <SliderField
        label="Height"
        value={value.capHeight}
        min={8}
        max={30}
        step={0.5}
        onChange={(capHeight) => update({ capHeight })}
      />
      <SliderField
        label="Width"
        value={value.stretch}
        min={0.5}
        max={1.6}
        step={0.05}
        format={formatPercent}
        onChange={(stretch) => update({ stretch })}
      />
      <SliderField
        label="Extra weight"
        value={value.thickness}
        min={0}
        max={4}
        step={0.25}
        onChange={(thickness) => update({ thickness })}
      />
      <SliderField
        label="Vertical position"
        value={value.offsetY}
        min={-8}
        max={8}
        step={0.5}
        onChange={(offsetY) => update({ offsetY })}
      />
      <EffectField value={value.effect} onChange={(effect) => update({ effect })} />
      {colorPages ? (
        <fieldset hidden={shownPages.length === 0}>
          <legend className="mb-2.5 text-sm font-medium">Text colors</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {shownPages.map((page) => (
              <ColorField
                key={page}
                label={pageLabel(firmware, page, colorPages)}
                value={value.colors[page]}
                onChange={(color) => setColor(page, color)}
              />
            ))}
          </div>
        </fieldset>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Text color</span>
          <ColorField
            isSmall
            label="Color"
            value={value.colors[0]}
            onChange={(color) => setColor(0, color)}
          />
        </div>
      )}
    </>
  )
}
