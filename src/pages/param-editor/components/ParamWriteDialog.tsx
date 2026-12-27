import { useMemo, useState } from 'react'

import { WriteDialog } from '@/components/WriteDialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import type { FlightControllerState } from '@/hooks/useFlightController'
import { compareParams, needsRestart } from '@/lib/ardupilot/device'
import type { ParamDocs } from '@/lib/ardupilot/docs'
import type { Params } from '@/lib/ardupilot/params'
import type { ParamChange } from '@/lib/device/reading'

import { useParamChoice } from '../hooks/useParamChoice'

import { ParamChecklist, UnsupportedParams } from './ParamChecklist'

interface ParamWriteDialogProps {
  device: FlightControllerState
  name: string
  params: Params
  changes: Params
  docs: ParamDocs | null
  onConfirmed?: (written: Params) => void
  onWritten: () => void
  onClose: () => void
}

export function ParamWriteDialog(props: ParamWriteDialogProps) {
  const { device, params, changes, docs, onConfirmed, onWritten, onClose } = props
  const [scope, setScope] = useState<'changes' | 'all'>(changes.size > 0 ? 'changes' : 'all')

  const { differences, unsupported } = useMemo(() => {
    if (!device.params) {
      return { differences: [], unsupported: [] }
    }

    const compared = compareParams(device.params, params, docs)

    const isWanted = ({ name, origin = name }: ParamChange) =>
      changes.has(origin) || !docs?.get(name)?.readOnly

    return { ...compared, differences: compared.changes.filter(isWanted) }
  }, [device.params, params, changes, docs])

  // The firmware can be built without a function, or it creates the parameters only when it is on.
  const rejected = new Set(
    device.result?.failures.filter(({ actual }) => actual === null).map(({ name }) => name),
  )

  const accepted = differences.filter(({ name }) => !rejected.has(name))
  const mine = accepted.filter(({ name, origin = name }) => changes.has(origin))
  const listed = scope === 'changes' ? mine : accepted

  const skipped = [
    ...unsupported,
    ...differences
      .filter(({ name }) => rejected.has(name))
      .map(({ name, origin = name }) => origin),
  ].filter((origin) => scope === 'all' || changes.has(origin))

  const choice = useParamChoice(
    listed,
    // The calibration of another vehicle would break this one.
    (param) => !mine.some(({ name }) => name === param) && docs?.get(param)?.calibration === true,
  )

  return (
    <WriteDialog
      device={device}
      firmware="ardupilot"
      name={props.name}
      description="Only the selected parameters are written. The flight controller confirms each of them."
      changes={choice.picked}
      isMatching={listed.length === 0}
      matchingText={
        scope === 'changes'
          ? 'The flight controller has your changes.'
          : 'The flight controller has the same parameters.'
      }
      backup={{ extension: 'param', text: ({ source }) => source }}
      needsRestart={(param) => needsRestart(param) || docs?.get(param)?.restart === true}
      skipped={rejected}
      onConfirmed={onConfirmed}
      onWritten={onWritten}
      onClose={onClose}
    >
      {changes.size > 0 && accepted.length > mine.length && (
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          aria-label="What to write"
          value={scope}
          onValueChange={(value) => value && setScope(value as typeof scope)}
        >
          <ToggleGroupItem value="changes">My changes ({mine.length})</ToggleGroupItem>
          <ToggleGroupItem value="all">All differences ({accepted.length})</ToggleGroupItem>
        </ToggleGroup>
      )}
      {listed.length > 0 && (
        <ParamChecklist key={scope} choice={choice} docs={docs} label="Parameters to write" />
      )}
      <UnsupportedParams names={skipped} />
    </WriteDialog>
  )
}
