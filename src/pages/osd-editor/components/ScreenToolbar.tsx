import { Grid3x3Icon } from 'lucide-react'
import type { ReactNode } from 'react'

import { PlayButton } from '@/components/PlayButton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Toggle } from '@/components/ui/toggle'
import { SCENES, type SceneId } from '@/lib/ardupilot/flight'
import { SCREENS } from '@/lib/ardupilot/params'

import type { ScreenView } from '../hooks/useScreenView'

import { CenterLinesIcon } from './CenterLinesIcon'
import { ViewOptions } from './ViewOptions'

interface ViewToggleProps {
  label: string
  isOn: boolean
  onChange: (isOn: boolean) => void
  children: ReactNode
}

function ViewToggle({ label, isOn, onChange, children }: ViewToggleProps) {
  return (
    <Toggle
      variant="outline"
      className="aria-pressed:border-primary/50 aria-pressed:text-primary"
      aria-label={label}
      title={label}
      pressed={isOn}
      onPressedChange={onChange}
    >
      {children}
    </Toggle>
  )
}

interface ScreenToolbarProps {
  screen: number
  isOn: (screen: number) => boolean
  view: ScreenView
  /** The options of the screen. */
  children: ReactNode
  onScreenChange: (screen: number) => void
}

export function ScreenToolbar(props: ScreenToolbarProps) {
  const { screen, isOn, view, children, onScreenChange } = props

  return (
    <div className="flex flex-wrap items-center gap-3 pb-4">
      <Tabs value={String(screen)} onValueChange={(value) => onScreenChange(Number(value))}>
        <TabsList aria-label="OSD screen">
          {SCREENS.map((number) => (
            <TabsTrigger
              key={number}
              value={String(number)}
              title={isOn(number) ? undefined : 'This screen is off'}
              className={isOn(number) ? 'px-2.5' : 'px-2.5 opacity-60'}
            >
              <span className="max-sm:sr-only">Screen </span>
              {number}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {children}
      <div className="flex flex-wrap items-center gap-3 max-sm:contents md:ml-auto">
        <div className="flex items-center gap-2 max-sm:order-last">
          <Tabs value={view.scene} onValueChange={(value) => view.setScene(value as SceneId)}>
            <TabsList aria-label="Scene">
              {SCENES.map(({ id, label, title }) => (
                <TabsTrigger key={id} value={id} title={title} className="px-1.5 sm:px-2.5">
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <PlayButton isPlaying={view.isPlaying} onToggle={view.togglePlaying} />
          <ViewToggle label="Grid" isOn={view.hasGrid} onChange={view.showGrid}>
            <Grid3x3Icon />
          </ViewToggle>
          <ViewToggle label="Center lines" isOn={view.hasCenter} onChange={view.showCenter}>
            <CenterLinesIcon />
          </ViewToggle>
        </div>
        <ViewOptions
          goggles={view.goggles}
          camera={view.camera}
          onGoggles={view.setGoggles}
          onCamera={view.setCamera}
        />
      </div>
    </div>
  )
}
