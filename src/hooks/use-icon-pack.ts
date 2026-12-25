import { useEffect, useState } from 'react'
import { loadIconPack, type IconPack, type IconPackId } from '@/lib/edit/icon-packs'

/** Keeps returning the previous pack while the next one loads. */
export function useIconPack(id: IconPackId) {
  const [pack, setPack] = useState<IconPack | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let isCurrent = true
    loadIconPack(id).then(
      (loaded) => isCurrent && setPack(loaded),
      () => isCurrent && setFailed(true),
    )
    return () => {
      isCurrent = false
    }
  }, [id])
  return { pack, failed }
}
