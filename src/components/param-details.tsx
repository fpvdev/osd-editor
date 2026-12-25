import type { ReactNode } from 'react'
import { ExternalLinkIcon } from 'lucide-react'
import { NumberField } from '@/components/number-field'
import { Button } from '@/components/ui/button'
import { BitList, ValueField } from '@/components/value-field'
import type { ParamDocs } from '@/lib/ardupilot/docs'
import { formatValue, isOutOfRange, meaningOf, type ParamRow } from '@/lib/ardupilot/param-rows'

interface ParamDetailsProps {
  row: ParamRow
  docs: ParamDocs | null
  onChange: (value: number) => void
  onRevert: () => void
}

interface FactProps {
  label: string
  children: ReactNode
  action?: { label: string; run: () => void }
}

function Fact({ label, children, action }: FactProps) {
  return (
    <div className="flex min-h-7 items-center gap-3">
      <dt className="w-20 shrink-0 truncate text-muted-foreground" title={label}>
        {label}
      </dt>
      <dd className="min-w-0 flex-1 break-words">{children}</dd>
      {action && (
        <Button variant="outline" size="xs" onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  )
}

export function ParamDetails({ row, docs, onChange, onRevert }: ParamDetailsProps) {
  const { name, doc, value, original, initial, isChanged, isCustom } = row
  const describe = (number: number) => {
    const meaning = meaningOf(doc, number)
    return `${formatValue(number)}${meaning ? ` · ${meaning}` : ''}`
  }

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-1">
        <h2 className="font-mono font-medium break-all">{name}</h2>
        {doc && <p>{doc.label}</p>}
      </div>

      {doc?.bits && !doc.readOnly ? (
        <div className="space-y-3">
          <NumberField
            label={name}
            value={value}
            min={-Infinity}
            max={Infinity}
            className="tabular-nums"
            onChange={onChange}
          />
          <BitList bits={doc.bits} value={value} onChange={onChange} />
        </div>
      ) : (
        <ValueField name={name} doc={doc} value={value} className="w-full" onChange={onChange} />
      )}
      {isOutOfRange(doc, value) && <p className="text-amber-400">Outside of the usual range.</p>}

      {doc ? (
        <p className="whitespace-pre-line text-pretty text-muted-foreground">{doc.text}</p>
      ) : (
        docs && (
          <p className="text-pretty text-muted-foreground">
            ArduPilot {docs.version} has no description of this parameter. It can belong to another
            version or to a script.
          </p>
        )
      )}

      <dl className="space-y-1">
        {isChanged && (
          <Fact
            label="Before"
            action={{ label: original === undefined ? 'Remove' : 'Revert', run: onRevert }}
          >
            {original === undefined ? 'Not in this file' : describe(original)}
          </Fact>
        )}
        {initial !== undefined && !doc?.readOnly && (
          <Fact
            label="Default"
            action={isCustom ? { label: 'Set', run: () => onChange(initial) } : undefined}
          >
            {describe(initial)}
          </Fact>
        )}
        {doc?.range && (
          <Fact label="Range">
            {doc.range[0]} to {doc.range[1]} {doc.units}
          </Fact>
        )}
        {doc?.step !== undefined && <Fact label="Step">{doc.step}</Fact>}
      </dl>

      {doc?.restart && <p>Works after a restart of the flight controller.</p>}
      {doc?.readOnly && <p>The flight controller sets it on its own.</p>}
      {doc?.calibration && <p>Belongs to the calibration of this vehicle.</p>}

      {doc && docs && (
        <a
          href={`https://ardupilot.org/${docs.vehicle}/docs/parameters.html#${name.toLowerCase().replaceAll('_', '-')}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ArduPilot documentation
          <ExternalLinkIcon className="size-3.5" />
        </a>
      )}
    </div>
  )
}
