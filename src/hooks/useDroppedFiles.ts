import { useEffect, useEffectEvent } from 'react'

import { receiveDrops } from '@/lib/droppedFiles'

/** Takes the files that are dropped anywhere on the page, unless something above it takes them. */
export function useDroppedFiles(onFiles: (files: File[]) => void, isEnabled = true) {
  const receive = useEffectEvent(onFiles)

  useEffect(() => (isEnabled ? receiveDrops((files) => receive(files)) : undefined), [isEnabled])
}
