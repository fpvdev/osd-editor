import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { DownloadIcon, GitCompareIcon, SearchIcon, TriangleAlertIcon, UsbIcon } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { ChoiceSelect } from '@/components/choice-select'
import { HeaderButton, UndoButtons } from '@/components/header-buttons'
import { ParamCompareDialog } from '@/components/param-compare-dialog'
import { ParamDetails } from '@/components/param-details'
import { ParamList } from '@/components/param-list'
import { ParamWriteDialog } from '@/components/param-write-dialog'
import { ParamsExportDialog } from '@/components/params-export-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { canConnect, type FlightControllerState } from '@/hooks/use-flight-controller'
import { useParamChanges } from '@/hooks/use-param-changes'
import { useParamDocs } from '@/hooks/use-param-docs'
import { isDialogOpen } from '@/hooks/use-undo-keys'
import { useUnsavedWarning } from '@/hooks/use-unsaved-warning'
import { createRows, groupOf, groupRows, searchRows } from '@/lib/ardupilot/param-rows'
import type { ParamFile } from '@/lib/ardupilot/recent'
import { SECTIONS } from '@/lib/sections'
import { cn } from '@/lib/utils'

const ALL_GROUPS = 'all'
const WIDE = '(min-width: 64rem)'

type Filter = 'all' | 'changed' | 'custom'

interface ParamEditorProps {
  file: ParamFile
  device: FlightControllerState
  isSaveFailed: boolean
  /** Shown above the list. */
  children?: ReactNode
  onChange: (file: ParamFile) => void
  onRename: (name: string) => void
  onHome: () => void
  onSection: () => void
}

export function ParamEditor(props: ParamEditorProps) {
  const { file, device, isSaveFailed, children, onChange, onRename, onHome, onSection } = props
  const { name, isNew, isDevice, defaults } = file
  const edited = useParamChanges(file)
  const { source, base, params, changes, history, apply, revert, accept } = edited
  const { step, canUndo, canRedo } = edited
  const { docs, isFailed: isDocsFailed } = useParamDocs(base)
  const { isAtRisk, markExported } = useUnsavedWarning(isSaveFailed && changes.size > 0, history)
  const [filter, setFilter] = useState<Filter>('all')
  const [group, setGroup] = useState(ALL_GROUPS)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const [isDetailsOpen, setIsDetailsOpen] = useState(false)
  const [dialog, setDialog] = useState<'compare' | 'write' | 'export' | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const deferredQuery = useDeferredValue(query)

  useEffect(
    () => onChange({ name, source, isNew, isDevice, defaults, history }),
    [name, source, isNew, isDevice, defaults, history, onChange],
  )

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'f') return
      // The browser finds only the rows on the screen. The second press opens its own search.
      if (isDialogOpen() || document.activeElement === search.current) return
      event.preventDefault()
      search.current?.select()
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const rows = useMemo(
    () => createRows({ base, params, defaults, docs }),
    [base, params, defaults, docs],
  )
  const filters = useMemo(() => {
    const all: { id: Filter; label: string; rows: typeof rows }[] = [
      { id: 'all', label: 'All', rows },
      { id: 'changed', label: 'Changed', rows: rows.filter((row) => row.isChanged) },
    ]
    if (defaults) {
      const custom = rows.filter((row) => row.isCustom)
      all.push({ id: 'custom', label: 'Not default', rows: custom })
    }
    return all
  }, [rows, defaults])

  const filtered = filters.find(({ id }) => id === filter)?.rows ?? rows
  const found = useMemo(() => searchRows(filtered, deferredQuery), [filtered, deferredQuery])
  const groups = useMemo(() => groupRows(found), [found])
  const shown = useMemo(
    () => (group === ALL_GROUPS ? found : found.filter((row) => groupOf(row.name) === group)),
    [found, group],
  )
  const row = rows.find((row) => row.name === selected)

  const select = (param: string) => {
    setSelected(param)
    if (!window.matchMedia(WIDE).matches) setIsDetailsOpen(true)
  }

  const details = row && (
    <ParamDetails
      row={row}
      docs={docs}
      onChange={(value) => apply([[row.name, value]])}
      onRevert={() => revert([row.name])}
    />
  )

  return (
    <div className="flex h-svh flex-col">
      <AppHeader
        section={SECTIONS.params.label}
        title={name}
        badge={`${base.size} parameters`}
        onRename={onRename}
        onHome={onHome}
        onSection={onSection}
        isWide
      >
        <UndoButtons canUndo={canUndo} canRedo={canRedo} onStep={step} />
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
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-48 flex-1 sm:max-w-md">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={search}
              type="search"
              aria-label="Search parameters"
              placeholder="Search by name or description"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setGroup(ALL_GROUPS)
              }}
              className="pl-8"
            />
          </div>
          <ChoiceSelect
            label="Group"
            options={[
              { id: ALL_GROUPS, label: 'All groups' },
              ...groups.map(({ id, count }) => ({ id, label: `${id} (${count})` })),
            ]}
            value={group}
            className="lg:hidden"
            onChange={setGroup}
          />
          <Tabs value={filter} onValueChange={(value) => setFilter(value as Filter)}>
            <TabsList aria-label="Filter">
              {filters.map(({ id, label, rows }) => (
                <TabsTrigger key={id} value={id} className="gap-1.5 px-2.5">
                  {label}
                  <span className="text-xs text-muted-foreground tabular-nums">{rows.length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        {(isAtRisk || isDocsFailed) && (
          <p className="flex gap-2 text-sm text-pretty text-muted-foreground">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-400" />
            {isAtRisk
              ? 'The browser did not let the app save this file. Export it before you close the page.'
              : 'The descriptions could not be loaded. Reload the page to try again.'}
          </p>
        )}

        <div className="flex min-h-0 flex-1 gap-4">
          <nav
            aria-label="Groups"
            className="hidden w-44 shrink-0 overflow-y-auto text-sm lg:block"
          >
            <ul>
              {[{ id: ALL_GROUPS, count: found.length }, ...groups].map(({ id, count }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={id === group || undefined}
                    onClick={() => setGroup(id)}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset',
                      id === group ? 'bg-primary/15' : 'hover:bg-muted/50',
                    )}
                  >
                    <span className="truncate">{id === ALL_GROUPS ? 'All groups' : id}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <ParamList
            key={`${filter} ${group} ${deferredQuery}`}
            rows={shown}
            selected={selected}
            hasDefaults={defaults !== undefined}
            onSelect={select}
            onChange={(param, value) => apply([[param, value]])}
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

      {isDetailsOpen && details && (
        <Dialog open onOpenChange={setIsDetailsOpen}>
          <DialogContent
            className="max-h-[calc(100svh-2rem)] overflow-y-auto lg:hidden"
            onOpenAutoFocus={(event) => {
              // Focus in the field would open the keyboard of a phone.
              event.preventDefault()
              if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus()
            }}
          >
            <DialogHeader className="sr-only">
              <DialogTitle>{selected}</DialogTitle>
              <DialogDescription>Description and value of the parameter</DialogDescription>
            </DialogHeader>
            {details}
          </DialogContent>
        </Dialog>
      )}
      {dialog === 'compare' && (
        <ParamCompareDialog
          device={device}
          params={params}
          docs={docs}
          onUse={(values) => {
            apply(values)
            setFilter('changed')
            setGroup(ALL_GROUPS)
            setQuery('')
            setDialog(null)
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'write' && (
        <ParamWriteDialog
          device={device}
          name={name}
          params={params}
          changes={changes}
          docs={docs}
          onConfirmed={isDevice ? accept : undefined}
          onWritten={markExported}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'export' && (
        <ParamsExportDialog
          name={name}
          source={source}
          base={base}
          changes={changes}
          scopes={[
            { id: 'all', label: 'All', note: 'All parameters, with your changes.' },
            {
              id: 'changes',
              label: 'Changes only',
              note: 'Only what you changed here.',
              filter: (param) => changes.has(param),
            },
            ...(defaults
              ? [
                  {
                    id: 'custom',
                    label: 'Not default',
                    note: 'Only what is different from the defaults of the firmware.',
                    filter: (param: string) =>
                      rows.some((row) => row.name === param && row.isCustom),
                  },
                ]
              : []),
          ]}
          onExported={markExported}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  )
}
