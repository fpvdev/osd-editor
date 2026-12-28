import { DownloadIcon, GitCompareIcon, TriangleAlertIcon, UsbIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { ParamsExportDialog } from '@/components/ParamsExportDialog'
import { canConnect, type FlightControllerState } from '@/hooks/useFlightController'
import { useParamChanges } from '@/hooks/useParamChanges'
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning'
import { paramScopes } from '@/lib/ardupilot/exportScopes'
import { fileGuide, PARAM_FORMAT } from '@/lib/ardupilot/file'
import type { ParamRow } from '@/lib/ardupilot/paramRows'
import type { ParamFile } from '@/lib/ardupilot/recent'
import { SECTIONS } from '@/lib/sections'

import { useParamDocs } from '../hooks/useParamDocs'
import { useParamTable } from '../hooks/useParamTable'

import { ParamCompareDialog } from './ParamCompareDialog'
import { ParamDetails } from './ParamDetails'
import { ParamDetailsDialog } from './ParamDetailsDialog'
import { ParamGroups } from './ParamGroups'
import { ParamList } from './ParamList'
import { ParamToolbar } from './ParamToolbar'
import { ParamWriteDialog } from './ParamWriteDialog'

const WIDE = '(min-width: 64rem)'

const customNames = (rows: ParamRow[]) =>
  new Set(rows.filter((row) => row.isCustom).map((row) => row.name))

interface ParamEditorProps {
  file: ParamFile
  device: FlightControllerState
  isSaveFailed: boolean
  /** Shown above the list. */
  children?: ReactNode
  onChange: (file: ParamFile) => void
  onRename: (name: string) => void
  /** Called before a link of the header leaves the page. */
  onLeave: () => void
}

export function ParamEditor(props: ParamEditorProps) {
  const { file, device, isSaveFailed, children, onChange, onRename, onLeave } = props
  const { name, isNew, isDevice, defaults } = file
  const edited = useParamChanges(file, PARAM_FORMAT)
  const { source, base, params, changes, history, apply, revert } = edited
  const { docs, isFailed: isDocsFailed } = useParamDocs(base)
  const { isAtRisk, markExported } = useUnsavedWarning(isSaveFailed && changes.size > 0, history)
  const table = useParamTable({ base, params, defaults, docs })
  const [selected, setSelected] = useState<string | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [dialog, setDialog] = useState<'compare' | 'write' | 'export' | null>(null)

  useEffect(
    () => onChange({ name, source, isNew, isDevice, defaults, history }),
    [name, source, isNew, isDevice, defaults, history, onChange],
  )

  const closeDialog = () => setDialog(null)

  const select = (param: string) => {
    setSelected(param)

    if (!window.matchMedia(WIDE).matches) {
      setIsDetailsOpen(true)
    }
  }

  const row = table.rows.find((candidate) => candidate.name === selected)

  const details = row && (
    <ParamDetails
      row={row}
      docs={docs}
      onChange={(value) => apply([[row.name, value]], row.name)}
      onRevert={() => revert([row.name])}
    />
  )

  return (
    <div className="flex h-svh flex-col">
      <AppHeader
        section={SECTIONS.params}
        title={name}
        badge={`${base.size} parameters`}
        onRename={onRename}
        onLeave={onLeave}
        isWide
      >
        <UndoButtons canUndo={edited.canUndo} canRedo={edited.canRedo} onStep={edited.step} />
        <HeaderButton
          label="Compare"
          icon={<GitCompareIcon />}
          onClick={() => setDialog('compare')}
        />
        {canConnect() && (
          <HeaderButton label="Write" icon={<UsbIcon />} onClick={() => setDialog('write')} />
        )}
        <HeaderButton
          label="Export"
          icon={<DownloadIcon />}
          variant="default"
          onClick={() => setDialog('export')}
        />
      </AppHeader>

      <main className="flex min-h-0 flex-1 flex-col gap-3 px-4 py-4 sm:px-6">
        {children}
        <ParamToolbar table={table} />

        {(isAtRisk || isDocsFailed) && (
          <p className="flex gap-2 text-sm text-pretty text-muted-foreground">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-400" />
            {isAtRisk
              ? 'The browser did not let the app save this file. Export it before you close the page.'
              : 'The descriptions could not be loaded. Reload the page to try again.'}
          </p>
        )}

        <div className="flex min-h-0 flex-1 gap-4">
          <ParamGroups table={table} />
          <ParamList
            key={table.viewKey}
            rows={table.shown}
            selected={selected}
            hasDefaults={defaults !== undefined}
            onSelect={select}
            onChange={(param, value) => apply([[param, value]], param)}
            onRevert={(param) => revert([param])}
          />
          <aside className="hidden w-80 shrink-0 overflow-y-auto rounded-lg border p-4 lg:block">
            {details ?? (
              <p className="text-sm text-pretty text-muted-foreground">
                Select a parameter to see its description, range and default value.
              </p>
            )}
          </aside>
        </div>
      </main>

      {isDetailsOpen && row && (
        <ParamDetailsDialog name={row.name} onClose={() => setIsDetailsOpen(false)}>
          {details}
        </ParamDetailsDialog>
      )}
      {dialog === 'compare' && (
        <ParamCompareDialog
          device={device}
          params={params}
          docs={docs}
          onUse={(values) => {
            apply(values)
            table.showChanged()
            closeDialog()
          }}
          onClose={closeDialog}
        />
      )}
      {dialog === 'write' && (
        <ParamWriteDialog
          device={device}
          name={name}
          params={params}
          changes={changes}
          docs={docs}
          onConfirmed={isDevice ? edited.accept : undefined}
          onWritten={markExported}
          onClose={closeDialog}
        />
      )}
      {dialog === 'export' && (
        <ParamsExportDialog
          name={name}
          source={source}
          base={base}
          changes={changes}
          scopes={paramScopes(changes, defaults && customNames(table.rows))}
          format={PARAM_FORMAT}
          guide={fileGuide(source)}
          onExported={markExported}
          onClose={closeDialog}
        />
      )}
    </div>
  )
}
