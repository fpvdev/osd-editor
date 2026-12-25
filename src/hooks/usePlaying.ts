import { useState } from 'react'

/** The preview starts to move on its own, unless the system asks for less motion. */
export function usePlaying() {
  const [isPlaying, setIsPlaying] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  return { isPlaying, togglePlaying: () => setIsPlaying(!isPlaying) }
}
