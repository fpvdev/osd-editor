import { RecentList } from '@/components/RecentList'
import { listRecent, removeRecent, type RecentFont } from '@/lib/font/recent'
import { FHD_TILE } from '@/lib/font/types'
import { firmwareLabel } from '@/lib/symbols'

const details = ({ firmware, tileWidth }: RecentFont) => [
  firmwareLabel(firmware),
  tileWidth === FHD_TILE.width ? '1080p' : '720p',
]

interface RecentFontsProps {
  disabled: boolean
  onOpen: (id: string) => void
}

export function RecentFonts(props: RecentFontsProps) {
  return <RecentList list={listRecent} remove={removeRecent} details={details} {...props} />
}
