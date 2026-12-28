import { RadioGroup } from 'radix-ui'

export interface ChoiceCard<T extends string = string> {
  id: T
  label: string
  note: string
  /** Shown on the right. */
  value: string
  isDisabled?: boolean
}

interface ChoiceCardsProps<T extends string> {
  label: string
  cards: ChoiceCard<T>[]
  selected: T
  onSelect: (id: T) => void
}

/** Explains every choice, so they can be compared without a click. */
export function ChoiceCards<T extends string>(props: ChoiceCardsProps<T>) {
  const { label, cards, selected, onSelect } = props

  return (
    <RadioGroup.Root
      aria-label={label}
      value={selected}
      onValueChange={(id) => onSelect(id as T)}
      className="space-y-2"
    >
      {cards.map(({ id, label: title, note, value, isDisabled }) => (
        <RadioGroup.Item
          key={id}
          value={id}
          disabled={isDisabled}
          className="flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-checked:border-primary data-checked:bg-primary/5"
        >
          <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-input">
            <RadioGroup.Indicator className="size-2 rounded-full bg-primary" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{title}</span>
            <span className="block text-pretty text-muted-foreground">{note}</span>
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums max-sm:text-xs">
            {value}
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
