import { Grid3x3Icon } from 'lucide-react'

import { CenterLinesIcon } from '@/components/CenterLinesIcon'
import { ViewToggle } from '@/components/ViewToggle'

export interface Guides {
  hasGrid: boolean
  hasCenter: boolean
  showGrid: (isShown: boolean) => void
  showCenter: (isShown: boolean) => void
}

/** Shows and hides the lines over the screen. */
export function GuideToggles({ guides }: { guides: Guides }) {
  return (
    <>
      <ViewToggle label="Grid" isOn={guides.hasGrid} onChange={guides.showGrid}>
        <Grid3x3Icon />
      </ViewToggle>
      <ViewToggle label="Center lines" isOn={guides.hasCenter} onChange={guides.showCenter}>
        <CenterLinesIcon />
      </ViewToggle>
    </>
  )
}
