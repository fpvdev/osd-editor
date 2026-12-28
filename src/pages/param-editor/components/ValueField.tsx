import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'

import { CheckField } from '@/components/Fields'
import { NumberField } from '@/components/NumberField'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Choice, ParamDoc } from '@/lib/ardupilot/docs'
import { formatValue, hasBit, lastDigitOf, meaningOf, toggleBit } from '@/lib/ardupilot/paramRows'
import { cn } from '@/lib/utils'

const SEARCH_FROM = 8

interface ValueFieldProps {
  name: string
  doc: ParamDoc | undefined
  value: number
  className?: string
  onChange: (value: number) => void
}

interface ChoicesProps {
  name: string
  choices: Choice[]
  value: number
  onPick: (value: number) => void
}

function Choices({ name, choices, value, onPick }: ChoicesProps) {
  const [query, setQuery] = useState('')
  const typed = query.trim() === '' ? NaN : Number(query)
  const isNew = Number.isFinite(typed) && !choices.some(([known]) => known === typed)

  return (
    <Command label={name} defaultValue={`${value}`}>
      {choices.length >= SEARCH_FROM && (
        <CommandInput
          placeholder="Search or type a number"
          value={query}
          onValueChange={setQuery}
        />
      )}
      <CommandList>
        {!isNew && <CommandEmpty>Nothing found.</CommandEmpty>}
        <CommandGroup>
          {choices.map(([number, label]) => (
            <CommandItem
              key={number}
              value={`${number}`}
              keywords={[label]}
              data-checked={number === value}
              onSelect={() => onPick(number)}
            >
              <span className="w-7 shrink-0 text-right text-muted-foreground tabular-nums">
                {number}
              </span>
              {label}
            </CommandItem>
          ))}
          {isNew && (
            <CommandItem forceMount value="custom" onSelect={() => onPick(typed)}>
              Set to {typed}
            </CommandItem>
          )}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}

interface BitListProps {
  bits: Choice[]
  value: number
  onChange: (value: number) => void
}

export function BitList({ bits, value, onChange }: BitListProps) {
  return (
    <div className="space-y-2">
      {bits.map(([bit, label]) => (
        <CheckField
          key={bit}
          checked={hasBit(value, bit)}
          onChange={() => onChange(toggleBit(value, bit))}
        >
          {label}
        </CheckField>
      ))}
    </div>
  )
}

/** Edits a number, and offers a list when the numbers have a meaning. */
export function ValueField({ name, doc, value, className, onChange }: ValueFieldProps) {
  const [isOpen, setIsOpen] = useState(false)

  const number = (
    <NumberField
      label={name}
      value={value}
      format={formatValue}
      min={-Infinity}
      max={Infinity}
      isInteger={false}
      step={doc?.step ?? lastDigitOf(value)}
      className="h-8 min-w-0 flex-1 px-2 tabular-nums"
      onChange={onChange}
    />
  )

  if (doc?.readOnly || (!doc?.values && !doc?.bits)) {
    return (
      <div className={cn('flex min-w-0 items-center gap-2', className)}>
        {doc?.readOnly ? <span className="px-2 tabular-nums">{formatValue(value)}</span> : number}
        {doc?.units && (
          <span className="w-10 shrink-0 truncate text-xs text-muted-foreground" title={doc.units}>
            {doc.units}
          </span>
        )}
      </div>
    )
  }

  const meaning = meaningOf(doc, value)

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          aria-label={`${name}: ${formatValue(value)}${meaning ? `, ${meaning}` : ''}`}
          title={meaning}
          className={cn('min-w-0 justify-start gap-2 px-2 font-normal', className)}
        >
          <span className="shrink-0 tabular-nums">{formatValue(value)}</span>
          <span className="min-w-0 truncate text-muted-foreground">
            {meaning ?? 'Not in the list'}
          </span>
          <ChevronDownIcon className="ml-auto text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        className="w-80 max-w-[calc(100vw-2rem)] p-0"
      >
        {doc.values ? (
          <Choices
            name={name}
            choices={doc.values}
            value={value}
            onPick={(next) => {
              setIsOpen(false)
              onChange(next)
            }}
          />
        ) : (
          <div className="max-h-(--radix-popover-content-available-height) space-y-3 overflow-y-auto p-3">
            {number}
            <BitList bits={doc.bits!} value={value} onChange={onChange} />
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
