import { useLocation } from 'wouter'

import { RecentList } from '@/components/RecentList'
import { StartHeader } from '@/components/StartHeader'
import { useDefaultFont } from '@/hooks/useDefaultFont'
import { requestRecent } from '@/hooks/useRequestedRecent'
import type { RecentItem } from '@/lib/recent'
import { SECTIONS } from '@/lib/sections'

import { FontPicture } from './components/FontPicture'
import { ParamsPicture } from './components/ParamsPicture'
import { ScreenPicture } from './components/ScreenPicture'
import { ToolCard } from './components/ToolCard'
import { ToolIcon } from './components/ToolIcon'
import { VideoPicture } from './components/VideoPicture'
import { listWork, removeWork, splitId, type SavingTool } from './recentWork'

const KINDS: Record<SavingTool, string> = {
  font: 'Font',
  osd: 'OSD screens',
  params: 'Parameters',
}

const details = ({ id }: RecentItem) => [KINDS[splitId(id).tool]]
const icon = ({ id }: RecentItem) => <ToolIcon tool={splitId(id).tool} />

export function StartPage() {
  const [, navigate] = useLocation()
  const font = useDefaultFont('ardupilot')

  const open = (workId: string) => {
    const { tool, id } = splitId(workId)

    navigate(SECTIONS[tool].path, { state: requestRecent(id) })
  }

  return (
    <div className="min-h-svh">
      <StartHeader />
      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-14">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Set up your FPV OSD</h1>
          <p className="text-pretty text-muted-foreground">
            Everything works in the browser, and your files stay in it.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          <ToolCard
            tool="font"
            description="View, edit and create HD fonts for Betaflight, INAV and ArduPilot."
          >
            <FontPicture />
          </ToolCard>
          <ToolCard
            tool="osd"
            description="Arrange the OSD as your goggles show it, and convert it between firmwares."
          >
            <ScreenPicture font={font} />
          </ToolCard>
          <ToolCard
            tool="video"
            description="Put the OSD over the clean video of your air unit from an ArduPilot log."
          >
            <VideoPicture font={font} />
          </ToolCard>
          <ToolCard
            tool="params"
            description="Find, compare and change any parameter of your flight controller."
          >
            <ParamsPicture />
          </ToolCard>
        </div>
        <RecentList
          className="sm:gap-4 lg:grid-cols-3"
          list={listWork}
          remove={removeWork}
          details={details}
          icon={icon}
          onOpen={open}
        />
      </main>
    </div>
  )
}
