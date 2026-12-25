import { PlayButton } from '@/components/PlayButton'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { useCompact } from '../hooks/useCompact'

interface PreviewToolbarProps {
  screens: { id: string; label: string }[]
  screenId: string
  isPlaying: boolean
  onScreenChange: (id: string) => void
  onTogglePlaying: () => void
}

export function PreviewToolbar(props: PreviewToolbarProps) {
  const { screens, screenId, isPlaying, onScreenChange, onTogglePlaying } = props
  const isCompact = useCompact()

  return (
    <div className="flex w-full min-w-0 items-center gap-3 sm:w-auto">
      <PlayButton isPlaying={isPlaying} onToggle={onTogglePlaying} />
      {isCompact ? (
        <Select value={screenId} onValueChange={onScreenChange}>
          <SelectTrigger aria-label="OSD screen" className="flex-1">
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
      ) : (
        <Tabs value={screenId} onValueChange={onScreenChange}>
          <TabsList aria-label="OSD screen">
            {screens.map(({ id, label }) => (
              <TabsTrigger key={id} value={id} className="px-2.5">
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
    </div>
  )
}
