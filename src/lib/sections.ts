export interface Section {
  label: string
  path: string
}

export const SECTIONS = {
  font: { label: 'OSD Font Editor', path: '/font' },
  osd: { label: 'OSD Editor', path: '/osd' },
  video: { label: 'OSD Video', path: '/video' },
  params: { label: 'ArduPilot Parameter Editor', path: '/params' },
} satisfies Record<string, Section>

/** The question mark removes a shared font from the address. */
export const HOME_PATH = '/?'

export const startPath = ({ path }: Section) => `${path}?`
