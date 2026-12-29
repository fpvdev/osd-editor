/** How many of them are in a meter per second. */
export const SPEED_UNITS = { 'km/h': 3.6, mph: 2.23694, 'm/s': 1, kt: 1.94384 }

export type SpeedUnit = keyof typeof SPEED_UNITS
