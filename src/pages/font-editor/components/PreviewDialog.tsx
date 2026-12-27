import type { ReactNode } from 'react'

import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { Preview } from '@/lib/osd/previews'
import { cn } from '@/lib/utils'

/** As wide as the window allows while the whole dialog still fits its height. */
const SIZE =
  'flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-[min(100vw-2rem,100rem,max(56rem,(100svh-15.5rem)*16/9+22.5rem))]'

const COMPACT =
  'max-sm:gap-2 max-sm:**:data-[slot=dialog-description]:sr-only short:**:data-[slot=dialog-description]:sr-only'

/** The settings spread out while they fit the height. --rest is what the dialog takes without gaps. */
const SETTINGS_GAP =
  'gap-[clamp(0.5rem,(100svh-var(--rest))/6,1.5rem)] [--rest:42.5rem] max-sm:gap-4 low:[--rest:41rem] short:[--rest:32.5rem] stacked:gap-x-6 stacked:gap-y-4'

const TAB_GAP =
  'gap-[clamp(0.5rem,(100svh-var(--rest))/4,1.5rem)] [--rest:44rem] max-sm:gap-4 low:[--rest:41.5rem] short:[--rest:33.5rem] stacked:gap-x-6 stacked:gap-y-4'

export function PreviewDialogContent({ children }: { children: ReactNode }) {
  return <DialogContent className={cn(SIZE, COMPACT)}>{children}</DialogContent>
}

interface PreviewHeaderProps {
  title: string
  description: string
}

export function PreviewHeader({ title, description }: PreviewHeaderProps) {
  return (
    <DialogHeader className="pr-9">
      <DialogTitle>{title}</DialogTitle>
      <DialogDescription>{description}</DialogDescription>
    </DialogHeader>
  )
}

interface PreviewColumnsProps {
  preview: ReactNode
  isUpdating: boolean
  children: ReactNode
}

/** Only the settings are scrolled when there is not enough space. */
export function PreviewColumns({ preview, isUpdating, children }: PreviewColumnsProps) {
  return (
    <div className="flex min-h-0 flex-col gap-3 max-sm:gap-1.5 beside:grid beside:grid-rows-[minmax(0,1fr)] beside:grid-cols-[minmax(0,1fr)_19rem] beside:gap-6">
      <div className="min-w-0 shrink-0 max-sm:-mx-2 beside:max-w-[calc((100svh-10rem)*16/9)] stacked:mx-auto stacked:w-full stacked:max-w-[max(20rem,48svh*16/9)]">
        <div className="relative">
          {preview}
          {isUpdating && (
            // The delay keeps quick updates from flashing.
            <div className="pointer-events-none absolute right-2 bottom-2 animate-in rounded-full bg-black/60 p-1.5 text-white delay-100 fill-mode-backwards fade-in">
              <Spinner aria-label="Updating the preview" />
            </div>
          )}
        </div>
      </div>
      <div
        className={cn(
          '-mx-4 -mb-4 grid min-h-0 grid-cols-1 content-start overflow-y-auto overscroll-contain px-4 pt-1 pb-4 max-sm:pb-2 beside:-m-1 beside:p-1 stacked:grid-flow-dense stacked:grid-cols-2',
          SETTINGS_GAP,
        )}
      >
        {children}
      </div>
    </div>
  )
}

interface SettingsTabsProps {
  tabs: { id: string; label: string; content: ReactNode }[]
  value: string
  onChange: (id: string) => void
}

/** Every tab is as high as the highest one, so that the dialog does not jump. */
export function SettingsTabs({ tabs, value, onChange }: SettingsTabsProps) {
  return (
    <Tabs value={value} onValueChange={onChange} className="gap-4 low:gap-3 stacked:col-span-2">
      <TabsList aria-label="Settings" className="w-full">
        {tabs.map(({ id, label }) => (
          <TabsTrigger key={id} value={id}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="grid grid-cols-1">
        {tabs.map(({ id, content }) => (
          <TabsContent
            key={id}
            forceMount
            // Unlike visibility, opacity is not inherited, so the fields do not fade out one by one.
            inert={id !== value}
            value={id}
            className={cn(
              'col-start-1 row-start-1 grid min-w-0 grid-cols-1 content-start data-[state=inactive]:opacity-0 stacked:grid-cols-2',
              TAB_GAP,
            )}
          >
            {content}
          </TabsContent>
        ))}
      </div>
    </Tabs>
  )
}

interface PreviewFooterProps {
  screens: Preview[]
  screen: Preview
  onScreenChange: (id: string) => void
  /** The buttons of the dialog. */
  children: ReactNode
}

/** Has the switch between the preview screens on the left. */
export function PreviewFooter(props: PreviewFooterProps) {
  const { screens, screen, onScreenChange, children } = props

  return (
    <DialogFooter className="shrink-0 flex-row items-center max-sm:py-2 low:py-2">
      <Tabs value={screen.id} onValueChange={onScreenChange} className="mr-auto max-md:hidden">
        <TabsList aria-label="Preview screen">
          {screens.map(({ id, label }) => (
            <TabsTrigger key={id} value={id} className="px-2.5">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Select value={screen.id} onValueChange={onScreenChange}>
        <SelectTrigger aria-label="Preview screen" className="mr-auto min-w-0 md:hidden">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {screens.map(({ id, label }) => (
            <SelectItem key={id} value={id}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {children}
    </DialogFooter>
  )
}
