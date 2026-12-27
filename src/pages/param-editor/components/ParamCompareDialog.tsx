import { CheckIcon } from 'lucide-react'
import { useMemo, useState } from 'react'

import { DeviceReader } from '@/components/DeviceReader'
import { FileDrop } from '@/components/FileDrop'
import { PARAM_FILES, PARAM_FILES_HINT } from '@/components/ParamStart'
import { RecentList } from '@/components/RecentList'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FlightControllerState } from '@/hooks/useFlightController'
import { compareParams } from '@/lib/ardupilot/device'
import type { ParamDocs } from '@/lib/ardupilot/docs'
import { ParamsError, parseParams } from '@/lib/ardupilot/file'
import type { Params } from '@/lib/ardupilot/params'
import { recentParams } from '@/lib/ardupilot/recent'
import { adaptParams } from '@/lib/ardupilot/versions'
import type { Changes } from '@/lib/values'

import { useParamChoice } from '../hooks/useParamChoice'

import { ParamChecklist, UnsupportedParams } from './ParamChecklist'

interface Comparison {
  name: string
  params: Params
}

interface ParamCompareDialogProps {
  device: FlightControllerState
  params: Params
  docs: ParamDocs | null
  onUse: (changes: Changes) => void
  onClose: () => void
}

interface SourcesProps {
  device: FlightControllerState
  onChoose: (comparison: Comparison) => void
}

function Sources({ device, onChoose }: SourcesProps) {
  const [error, setError] = useState<string | null>(null)

  const attempt = async (read: () => Promise<Comparison>) => {
    try {
      onChoose(await read())
    } catch (cause) {
      setError(cause instanceof ParamsError ? cause.message : 'The browser could not read it.')
    }
  }

  const openFile = ([file]: File[]) => {
    if (!file) {
      return
    }

    void attempt(async () => ({ name: file.name, params: parseParams(await file.text()) }))
  }

  const openRecent = (id: string) =>
    void attempt(async () => {
      const { name, source, history } = (await recentParams.load(id))!

      return { name, params: new Map([...parseParams(source), ...history.present]) }
    })

  return (
    <>
      <DialogHeader>
        <DialogTitle>Compare</DialogTitle>
        <DialogDescription>
          Choose what to compare with. You will see the differences and can take the values you
          need.
        </DialogDescription>
      </DialogHeader>
      {error && <p className="text-destructive">{error}</p>}
      <FileDrop accept={PARAM_FILES} hint={PARAM_FILES_HINT} onFiles={openFile}>
        Choose a parameter file or drop it here
      </FileDrop>
      <DeviceReader
        device={device}
        firmwares={['ardupilot']}
        onStart={() => setError(null)}
        onRead={({ params, board }) => onChoose({ name: board ?? 'Flight controller', params })}
      />
      <RecentList list={recentParams.list} onOpen={openRecent} />
    </>
  )
}

interface DifferencesProps {
  comparison: Comparison
  params: Params
  docs: ParamDocs | null
  onUse: (changes: Changes) => void
  onBack: () => void
  onClose: () => void
}

function Differences(props: DifferencesProps) {
  const { comparison, params, docs, onUse, onBack, onClose } = props
  const other = comparison.params

  const { changes, unsupported, missing } = useMemo(() => {
    const compared = compareParams(params, other, docs)
    const known = new Set(adaptParams(other, params).map(({ name }) => name))

    return {
      // The firmware sets some of the values on its own, so their differences do not matter.
      changes: compared.changes.filter((change) => !docs?.get(change.name)?.readOnly),
      unsupported: compared.unsupported,
      missing: [...params.keys()].filter((param) => !known.has(param)).length,
    }
  }, [params, other, docs])

  const choice = useParamChoice(changes, (param) => docs?.get(param)?.calibration === true)
  const { picked } = choice

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-6 break-all">Compare with {comparison.name}</DialogTitle>
        <DialogDescription className={changes.length === 0 ? 'sr-only' : undefined}>
          Values now → values of {comparison.name}. The selected ones are taken into the opened
          file.
        </DialogDescription>
      </DialogHeader>
      {changes.length > 0 ? (
        <ParamChecklist choice={choice} docs={docs} label="Differences" />
      ) : (
        <div role="status" className="flex flex-col items-center py-4 text-center">
          <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
            <CheckIcon className="size-6" strokeWidth={2.5} />
          </span>
          <p className="text-base font-medium">No differences</p>
        </div>
      )}
      <UnsupportedParams names={unsupported} />
      {missing > 0 && (
        <p className="text-pretty text-muted-foreground">
          {missing} of your parameters {missing === 1 ? 'is' : 'are'} not there and{' '}
          {missing === 1 ? 'stays' : 'stay'} as {missing === 1 ? 'it is' : 'they are'}.
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        {changes.length > 0 ? (
          <Button
            disabled={picked.length === 0}
            onClick={() => onUse(picked.map(({ name, to }) => [name, to]))}
          >
            Use {picked.length} {picked.length === 1 ? 'value' : 'values'}
          </Button>
        ) : (
          <Button onClick={onClose}>Done</Button>
        )}
      </DialogFooter>
    </>
  )
}

export function ParamCompareDialog(props: ParamCompareDialogProps) {
  const { device, params, docs, onUse, onClose } = props
  const [comparison, setComparison] = useState<Comparison | null>(null)

  return (
    <Dialog open onOpenChange={(open) => !open && !device.isBusy && onClose()}>
      <DialogContent
        className={
          comparison
            ? 'flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-lg'
            : 'max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg'
        }
      >
        {comparison ? (
          <Differences
            comparison={comparison}
            params={params}
            docs={docs}
            onUse={onUse}
            onBack={() => setComparison(null)}
            onClose={onClose}
          />
        ) : (
          <Sources device={device} onChoose={setComparison} />
        )}
      </DialogContent>
    </Dialog>
  )
}
