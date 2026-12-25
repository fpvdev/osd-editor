import { recentLayouts, recentParams } from '@/lib/ardupilot/recent'
import { listRecent, removeRecent } from '@/lib/font/recent'
import type { RecentItem } from '@/lib/recent'
import { SECTIONS } from '@/lib/sections'

const MAX_SHOWN = 6

export type Tool = keyof typeof SECTIONS

const LISTS: Record<
  Tool,
  { list: () => Promise<RecentItem[]>; remove: (id: string) => Promise<void> }
> = {
  font: { list: listRecent, remove: removeRecent },
  ardupilot: recentLayouts,
  params: recentParams,
}

const TOOLS = Object.keys(LISTS) as Tool[]

/** Each tool has a list of its own, so the ids here begin with the tool. */
export function splitId(id: string) {
  const end = id.indexOf(':')

  return { tool: id.slice(0, end) as Tool, id: id.slice(end + 1) }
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
