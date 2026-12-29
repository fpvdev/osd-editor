import { MinusIcon, PlusIcon } from 'lucide-react'

import { ChoiceIcons } from '@/components/ChoiceIcons'
import { ChoiceSelect } from '@/components/ChoiceSelect'
import { ColorSelect } from '@/components/ColorSelect'
import { Hint } from '@/components/Hint'
import { NumberField } from '@/components/NumberField'
import { SegmentButton } from '@/components/SegmentButton'
import { SEGMENT_BUTTON, SEGMENT_FIELD, SEGMENT_INPUT, SEGMENTS } from '@/components/segments'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import type { Elements } from '@/hooks/useElements'
import type { CustomSettings } from '@/lib/osd/model'
import { cn } from '@/lib/utils'

/** A cross with its shadow. */
const ShadowIcon = () => (
  <svg aria-hidden viewBox="0 0 18 18" stroke="currentColor" strokeWidth={2} className="size-4.5">
    <path d="M11 5v12M5 11h12" opacity={0.4} />
    <path d="M7 1v12M1 7h12" />
  </svg>
)

interface CustomFieldsProps extends Omit<CustomSettings, 'reset'> {
  onChange: Elements['change']
}

/** The settings that all custom elements share, for a grid of two columns. */
export function CustomFields(props: CustomFieldsProps) {
  const { choices, icons, checks, size, colors, toggles, onChange } = props
  const resize = (next: number) => onChange(size.change(next), size.label)

  /** Several checks leave no place for the colors. */
  const hasRowOfChecks = checks.length > 1

  const checkFields = checks.map(({ name, label, value, change }) => (
    <label
      key={name}
      className={cn(
        SEGMENT_FIELD,
        'min-w-fit flex-3 cursor-pointer gap-1.5 border-r px-1.5 last:border-r-0 @min-[10rem]:gap-3 dark:border-input',
      )}
    >
      {label}
      <Checkbox checked={value} onCheckedChange={(checked) => onChange(change(checked === true))} />
    </label>
  ))

  return (
    <>
      {choices.map(({ name, options, value, change }) => (
        <ChoiceSelect
          key={name}
          label={name}
          options={options}
          value={value}
          className="w-full"
          onChange={(next) => onChange(change(next))}
        />
      ))}
      {icons.map((setting) => (
        <ChoiceIcons
          key={setting.name}
          setting={setting}
          onChange={(next) => onChange(setting.change(next))}
        />
      ))}
      <div className={SEGMENTS}>
        <SegmentButton
          label="Smaller"
          icon={MinusIcon}
          className="w-9"
          disabled={size.value <= size.min}
          onClick={() => resize(size.value - 1)}
        />
        <label className={SEGMENT_FIELD}>
          {size.label}
          <NumberField
            label={size.label}
            value={size.value}
            min={size.min}
            max={size.max}
            className={cn(SEGMENT_INPUT, 'w-5')}
            onChange={resize}
          />
        </label>
        <SegmentButton
          label="Larger"
          icon={PlusIcon}
          className="w-9"
          disabled={size.value >= size.max}
          onClick={() => resize(size.value + 1)}
        />
      </div>
      {hasRowOfChecks && <div className={cn(SEGMENTS, '@container col-span-2')}>{checkFields}</div>}
      <div
        className={cn(
          SEGMENTS,
          '@container',
          hasRowOfChecks ? 'col-span-2' : 'last:odd:col-span-2',
        )}
      >
        {!hasRowOfChecks && checkFields}
        {colors.map((setting) => (
          <ColorSelect key={setting.name} setting={setting} onApply={onChange} />
        ))}
        {toggles.map(({ name, label, value, change }) => (
          <Hint key={name} text={label}>
            <Button
              variant="ghost"
              aria-label={label}
              aria-pressed={value}
              className={cn(
                SEGMENT_BUTTON,
                'flex-1 aria-pressed:bg-muted aria-pressed:text-foreground',
              )}
              onClick={() => onChange(change(!value))}
            >
              <ShadowIcon />
            </Button>
          </Hint>
        ))}
      </div>
    </>
  )
}
