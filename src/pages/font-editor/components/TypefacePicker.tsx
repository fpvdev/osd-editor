import { ChevronDownIcon } from 'lucide-react'
import { useEffect, useRef, useState, type UIEvent } from 'react'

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
import { Spinner } from '@/components/ui/spinner'
import { loadCatalog, searchCatalog, type CatalogTypeface } from '@/lib/edit/typefaceCatalog'
import { loadTypeface, type Typeface } from '@/lib/edit/typefaces'

const BATCH = 40
const LOAD_AHEAD = 400
const SAMPLE = '16.8 ACRO'

interface TypefacePickerProps {
  value: Typeface
  onChange: (typeface: Typeface) => void
}

/** Some text in the typeface, which is downloaded once the sample is on screen. */
function TypefaceSample({ typeface }: { typeface: CatalogTypeface }) {
  const element = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        return
      }

      observer.disconnect()
      loadTypeface(typeface).catch(() => {})
    })

    observer.observe(element.current!)

    return () => observer.disconnect()
  }, [typeface])

  return (
    <span
      ref={element}
      aria-hidden
      className="max-w-24 shrink-0 truncate text-base/5"
      style={{ fontFamily: `"${typeface.family}", var(--font-sans)` }}
    >
      {SAMPLE}
    </span>
  )
}

function TypefaceList({ value, onChange }: TypefacePickerProps) {
  const list = useRef<HTMLDivElement>(null)
  const [catalog, setCatalog] = useState<CatalogTypeface[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(BATCH)

  useEffect(() => {
    let isCurrent = true

    loadCatalog().then(
      (loaded) => isCurrent && setCatalog(loaded),
      () => isCurrent && setFailed(true),
    )

    return () => {
      isCurrent = false
    }
  }, [attempt])

  const retry = () => {
    setFailed(false)
    setAttempt(attempt + 1)
  }

  if (failed) {
    return (
      <div className="space-y-3 p-3">
        <p className="text-sm text-pretty text-muted-foreground">
          Could not load the list of typefaces. Check the connection or upload a file.
        </p>
        <Button variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
      </div>
    )
  }

  if (!catalog) {
    return (
      <div className="flex justify-center p-6">
        <Spinner />
      </div>
    )
  }

  const found = searchCatalog(catalog, query)
  const shown = found.slice(0, limit)
  const isBrowsing = query.trim() === ''

  const search = (text: string) => {
    setQuery(text)
    setLimit(BATCH)
    list.current?.scrollTo(0, 0)
  }

  const showMore = ({ currentTarget: { scrollHeight, scrollTop, clientHeight } }: UIEvent) => {
    if (scrollHeight - scrollTop - clientHeight < LOAD_AHEAD && limit < found.length) {
      setLimit(limit + BATCH)
    }
  }

  const items = (typefaces: CatalogTypeface[]) =>
    typefaces.map((typeface) => (
      <CommandItem
        key={typeface.id}
        value={typeface.id}
        data-checked={typeface.family === value.family}
        onSelect={() => onChange({ ...typeface })}
      >
        <span className="min-w-0 flex-1 truncate">{typeface.label}</span>
        <TypefaceSample typeface={typeface} />
      </CommandItem>
    ))

  return (
    <Command shouldFilter={false} label="Typefaces">
      <CommandInput
        autoFocus
        placeholder={`Search ${catalog.length.toLocaleString('en')} typefaces`}
        value={query}
        onValueChange={search}
      />
      <CommandList ref={list} onScroll={showMore}>
        <CommandEmpty>Nothing found.</CommandEmpty>
        {isBrowsing ? (
          <>
            <CommandGroup heading="Suggested">
              {items(shown.filter(({ isSuggested }) => isSuggested))}
            </CommandGroup>
            <CommandGroup heading="All">
              {items(shown.filter(({ isSuggested }) => !isSuggested))}
            </CommandGroup>
          </>
        ) : (
          shown.length > 0 && <CommandGroup>{items(shown)}</CommandGroup>
        )}
      </CommandList>
    </Command>
  )
}

export function TypefacePicker({ value, onChange }: TypefacePickerProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Popover modal open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={isOpen}
          aria-label="Typeface"
          className="min-w-0 flex-1 justify-between font-normal"
        >
          <span className="truncate">{value.label}</span>
          <ChevronDownIcon className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={8} className="w-80 p-0">
        <TypefaceList
          value={value}
          onChange={(typeface) => {
            onChange(typeface)
            setIsOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
