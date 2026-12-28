import type { VideoSettings } from './useVideoSettings'

export const MAX_MARGIN = 20

const FEET_IN_METER = 3.28084

/** Kept instead of a number, so that the limit is round in both units. */
const USUAL_ALTITUDE = 'usual'

/** How the OSD of the video differs from the one in the goggles. */
export function useOsdOptions(isInFeet: boolean, { settings, change }: VideoSettings) {
  const unitsInMeter = isInFeet ? FEET_IN_METER : 1
  const usualAltitude = isInFeet ? 400 : 120
  const chosenAltitude = Math.round(Number(settings.maxAltitude) * unitsInMeter)
  const maxAltitude = chosenAltitude > 0 ? chosenAltitude : usualAltitude
  const isAltitudeLimited = settings.maxAltitude !== null

  return {
    /** Percent of the picture. */
    margin: Math.min(MAX_MARGIN, Math.max(0, Number(settings.margin) || 0)),
    setMargin: (margin: number) => change({ margin: margin > 0 ? String(margin) : null }),
    isSmooth: settings.smooth !== null,
    setSmooth: (isSmooth: boolean) => change({ smooth: isSmooth ? 'on' : null }),
    isAltitudeLimited,
    setAltitudeLimited: (isLimited: boolean) =>
      change({ maxAltitude: isLimited ? USUAL_ALTITUDE : null }),
    altitudeUnit: isInFeet ? 'ft' : 'm',
    /** In the units of the OSD. */
    maxAltitude,
    setMaxAltitude: (altitude: number) => change({ maxAltitude: String(altitude / unitsInMeter) }),
    /** In meters. */
    altitudeLimit: isAltitudeLimited ? maxAltitude / unitsInMeter : Infinity,
  }
}

export type OsdOptions = ReturnType<typeof useOsdOptions>
