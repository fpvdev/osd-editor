import { LayoutDashboardIcon, SlidersHorizontalIcon, TypeIcon } from 'lucide-react'
import { Link } from 'wouter'
import { StartHeader } from '@/components/start-header'
import { Button } from '@/components/ui/button'
import { SECTIONS } from '@/lib/sections'

const TOOLS = [
  {
    ...SECTIONS.font,
    icon: TypeIcon,
    description: 'View, edit and create HD fonts for Betaflight, INAV and ArduPilot.',
  },
  {
    ...SECTIONS.ardupilot,
    icon: LayoutDashboardIcon,
    description: 'Arrange the screens of your flight controller as the goggles show them.',
  },
  {
    ...SECTIONS.params,
    icon: SlidersHorizontalIcon,
    description: 'Find, compare and change any parameter of your flight controller.',
  },
]

export function StartPage() {
  return (
    <div className="min-h-svh">
      <StartHeader />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-12 sm:px-6 sm:py-20">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a tool</h1>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map(({ label, path, icon: Icon, description }) => (
            <Button
              key={path}
              variant="outline"
              className="h-auto flex-col items-start justify-start gap-3 p-5 text-left whitespace-normal"
              asChild
            >
              <Link href={path}>
                <Icon className="size-6 text-primary" />
                <span className="space-y-1">
                  <span className="block text-base font-medium">{label}</span>
                  <span className="block text-pretty font-normal text-muted-foreground">
                    {description}
                  </span>
                </span>
              </Link>
            </Button>
          ))}
        </div>
      </main>
    </div>
  )
}
