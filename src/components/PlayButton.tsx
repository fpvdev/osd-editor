import { PauseIcon, PlayIcon } from 'lucide-react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'

interface PlayButtonProps {
  isPlaying: boolean
  onToggle: () => void
}

export function PlayButton({ isPlaying, onToggle }: PlayButtonProps) {
  const label = isPlaying ? 'Pause' : 'Play'

  return (
    <Hint text={label}>
      <Button variant="outline" size="icon" aria-label={label} onClick={onToggle}>
        {isPlaying ? <PauseIcon /> : <PlayIcon />}
      </Button>
    </Hint>
  )
}
