import { recentLayouts, recentParams } from '@/lib/ardupilot/recent'
import { listRecent, removeRecent } from '@/lib/font/recent'
import type { RecentItem } from '@/lib/recent'
import { SECTIONS } from '@/lib/sections'

const MAX_SHOWN = 6

export type Tool = keyof typeof SECTIONS
/** Videos are too large to be kept in the browser. */
export type SavingTool = Exclude<Tool, 'video'>

const LISTS: Record<
  SavingTool,
  { list: () => Promise<RecentItem[]>; remove: (id: string) => Promise<void> }
> = {
  font: { list: listRecent, remove: removeRecent },
  osd: recentLayouts,
  params: recentParams,
}

const TOOLS = Object.keys(LISTS) as SavingTool[]

/** Each tool has a list of its own, so the ids here begin with the tool. */
export function splitId(id: string) {
  const end = id.indexOf(':')

  return { tool: id.slice(0, end) as SavingTool, id: id.slice(end + 1) }
}

/** The last documents of all tools. */
export async function listWork(): Promise<RecentItem[]> {
  const lists = await Promise.all(
    TOOLS.map(async (tool) => {
      const items = await LISTS[tool].list().catch(() => [])

      return items.map((item) => ({ ...item, id: `${tool}:${item.id}` }))
    }),
  )

  return lists
    .flat()
    .toSorted((a, b) => b.savedAt - a.savedAt)
    .slice(0, MAX_SHOWN)
}

export function removeWork(workId: string) {
  const { tool, id } = splitId(workId)

  return LISTS[tool].remove(id)
}
