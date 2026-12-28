/** What search engines and previews of links show. */
export interface PageInfo {
  path: string
  title: string
  description: string
}

export interface Section extends PageInfo {
  label: string
}

export const HOME: PageInfo = {
  path: '/',
  title: 'FPV OSD Tools for Betaflight, INAV and ArduPilot - FPVdev',
  description:
    'Free browser tools for FPV OSD: edit HD fonts, arrange and convert OSD screens, put the OSD from a flight log over your video, and edit ArduPilot parameters.',
}

export const SECTIONS = {
  font: {
    label: 'OSD Font Editor',
    path: '/font',
    title: 'HD OSD Font Editor for Walksnail, HDZero and DJI - FPVdev',
    description:
      'View, edit and create OSD fonts for Walksnail Avatar, HDZero, wtfos and HaloOS. Change icons, typeface and logo, and preview the font on real OSD screens.',
  },
  osd: {
    label: 'OSD Editor',
    path: '/osd',
    title: 'OSD Editor for Betaflight, INAV and ArduPilot - FPVdev',
    description:
      'Arrange the OSD of your goggles in the browser and convert the layout between Betaflight, INAV and ArduPilot. Works over USB, with a parameter file or a CLI dump.',
  },
  video: {
    label: 'OSD Overlay',
    path: '/overlay',
    title: 'OSD Overlay for FPV Video from a Flight Log - FPVdev',
    description:
      'Add the OSD to a clean FPV video from an ArduPilot, INAV or Betaflight log. Matched automatically, with stick overlays. Save an MP4 or a transparent OSD.',
  },
  params: {
    label: 'ArduPilot Parameter Editor',
    path: '/params',
    title: 'ArduPilot Parameter Editor and Compare Tool - FPVdev',
    description:
      'Search, edit and compare ArduPilot parameters in the browser, with descriptions, ranges and units. Read and write the flight controller over USB.',
  },
} satisfies Record<string, Section>
