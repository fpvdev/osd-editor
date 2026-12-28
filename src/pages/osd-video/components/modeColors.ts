import type { ModeKind } from '@/lib/ardupilot/log/modes'

/** Most of them are as in the tracks of flightlog2kml, which is made for INAV. */
export const MODE_COLORS: Record<ModeKind, string> = {
  manual: 'text-blue-400',
  assisted: 'text-cyan-400',
  altitude: 'text-lime-400',
  position: 'text-green-500',
  cruise: 'text-purple-400',
  mission: 'text-white',
  return: 'text-yellow-300',
  landing: 'text-orange-400',
  tuning: 'text-pink-400',
  other: 'text-neutral-400',
}
