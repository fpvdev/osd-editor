import { bytesOf } from './boxes'

const hex = (value: number, digits = 2) => value.toString(16).toUpperCase().padStart(digits, '0')

/** For example avc1.64002A, from the settings in the avcC box. */
const avcCodec = (name: string, view: DataView) =>
  `${name}.${[1, 2, 3].map((at) => hex(view.getUint8(at))).join('')}`

const PROFILE_SPACES = ['', 'A', 'B', 'C']

function reverseBits(value: number) {
  let reversed = 0

  for (let bit = 0; bit < 32; bit++) {
    reversed = reversed * 2 + ((value >>> bit) & 1)
  }

  return reversed
}

/** For example hvc1.2.4.L183.B0, from the settings in the hvcC box. */
function hevcCodec(name: string, view: DataView) {
  const profile = view.getUint8(1)
  const constraints = [...bytesOf(view).subarray(6, 12)]

  while (constraints.at(-1) === 0) {
    constraints.pop()
  }

  return [
    name,
    `${PROFILE_SPACES[profile >> 6]}${profile & 0x1f}`,
    hex(reverseBits(view.getUint32(2)), 1),
    `${profile & 0x20 ? 'H' : 'L'}${view.getUint8(12)}`,
    ...constraints.map((value) => hex(value, 1)),
  ].join('.')
}

/** The names of the samples, the boxes with their settings and how to name the codec. */
export const CODECS: Record<
  string,
  { settings: string; codecOf: (name: string, view: DataView) => string }
> = {
  avc1: { settings: 'avcC', codecOf: avcCodec },
  avc3: { settings: 'avcC', codecOf: avcCodec },
  hvc1: { settings: 'hvcC', codecOf: hevcCodec },
  hev1: { settings: 'hvcC', codecOf: hevcCodec },
}
