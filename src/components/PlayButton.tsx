import { PauseIcon, PlayIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'

interface PlayButtonProps {
  isPlaying: boolean
  onToggle: () => void
}

export function PlayButton({ isPlaying, onToggle }: PlayButtonProps) {
  const label = isPlaying ? 'Pause' : 'Play'

  return (
    <Button variant="outline" size="icon" aria-label={label} title={label} onClick={onToggle}>
      {isPlaying ? <PauseIcon /> : <PlayIcon />}
    </Button>
  )
}
