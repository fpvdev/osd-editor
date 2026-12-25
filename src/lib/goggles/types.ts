/** An error whose text is ready for the user. */
export class GogglesError extends Error {}

export interface FontFile {
  /** From the root of the card or from the font folder of the goggles. */
  path: string
  bytes: Uint8Array
}
