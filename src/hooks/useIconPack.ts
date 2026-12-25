import { useEffect, useState } from 'react'

import { loadIconPack, type IconPack, type IconStyle } from '@/lib/edit/iconPacks'

/** Keeps returning the previous pack while the next one loads. */
export function useIconPack(style: IconStyle) {
  const [pack, setPack] = useState<IconPack | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let isCurrent = true

    loadIconPack(style).then(
      (loaded) => isCurrent && setPack(loaded),
      () => isCurrent && setFailed(true),
    )

    return () => {
      isCurrent = false
    }
  }, [style])

  return { pack, failed }
}
