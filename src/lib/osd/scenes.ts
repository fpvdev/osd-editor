/** Situations that the sample flight of every firmware can show. */
export const SCENES = [
  { id: 'flight', label: 'Flight', title: 'In flight' },
  { id: 'warnings', label: 'Warnings', title: 'Low battery, bad signal and other warnings' },
  { id: 'ground', label: 'Ground', title: 'On the ground, no GPS' },
] as const

export type SceneId = (typeof SCENES)[number]['id']
