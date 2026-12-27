export const MESSAGE = {
  heartbeat: 0,
  paramRequestRead: 20,
  paramRequestList: 21,
  paramValue: 22,
  paramSet: 23,
  commandLong: 76,
  commandAck: 77,
  fileTransfer: 110,
  statusText: 253,
  paramError: 345,
}

/** Who sends a heartbeat. */
export const AUTOPILOT = { ardupilot: 3, none: 8 }

/** The full length and the CRC seed of each message, from the MAVLink definitions. */
const FORMATS = new Map([
  [MESSAGE.heartbeat, { length: 9, seed: 50 }],
  [MESSAGE.paramRequestRead, { length: 20, seed: 214 }],
  [MESSAGE.paramRequestList, { length: 2, seed: 159 }],
  [MESSAGE.paramValue, { length: 25, seed: 220 }],
  [MESSAGE.paramSet, { length: 23, seed: 168 }],
  [MESSAGE.commandLong, { length: 33, seed: 152 }],
  [MESSAGE.commandAck, { length: 10, seed: 143 }],
  [MESSAGE.fileTransfer, { length: 254, seed: 84 }],
  [MESSAGE.statusText, { length: 54, seed: 83 }],
  [MESSAGE.paramError, { length: 21, seed: 209 }],
])

const START_V1 = 0xfe
const START_V2 = 0xfd
const HEADER_V1 = 6
const HEADER_V2 = 10
const CRC_LENGTH = 2
const SIGNATURE_LENGTH = 13
const IS_SIGNED = 1

/** Ids that ground stations use. */
const SENDER = { system: 255, component: 190 }

function checksum(bytes: Uint8Array, seed: number) {
  let crc = 0xffff

  const add = (byte: number) => {
    let next = byte ^ (crc & 0xff)

    next = (next ^ (next << 4)) & 0xff
    crc = ((crc >> 8) ^ (next << 8) ^ (next << 3) ^ (next >> 4)) & 0xffff
  }

  bytes.forEach(add)
  add(seed)

  return crc
}

export interface Message {
  id: number
  system: number
  component: number
  /** Always has the full length. */
  payload: DataView
}

export function writeFrame(id: number, sequence: number, fill: (payload: DataView) => void) {
  const { length, seed } = FORMATS.get(id)!
  const payload = new Uint8Array(length)

  fill(new DataView(payload.buffer))
  let size = length

  while (size > 1 && payload[size - 1] === 0) {
    size--
  }

  const frame = new Uint8Array(HEADER_V2 + size + CRC_LENGTH)
  const { system, component } = SENDER

  frame.set([START_V2, size, 0, 0, sequence & 0xff, system, component, id & 0xff, id >> 8, 0])
  frame.set(payload.subarray(0, size), HEADER_V2)
  const crc = checksum(frame.subarray(1, HEADER_V2 + size), seed)

  frame.set([crc & 0xff, crc >> 8], HEADER_V2 + size)

  return frame
}

/** Finds the known messages of MAVLink 1 and 2 in a stream. */
export class FrameReader {
  private rest = new Uint8Array(0)

  push(chunk: Uint8Array): Message[] {
    const bytes = new Uint8Array(this.rest.length + chunk.length)

    bytes.set(this.rest)
    bytes.set(chunk, this.rest.length)

    const messages: Message[] = []
    let at = 0

    while (at < bytes.length) {
      const isV2 = bytes[at] === START_V2

      if (!isV2 && bytes[at] !== START_V1) {
        at++
        continue
      }

      const header = isV2 ? HEADER_V2 : HEADER_V1

      if (at + header > bytes.length) {
        break
      }

      const size = bytes[at + 1]
      const signature = isV2 && bytes[at + 2] & IS_SIGNED ? SIGNATURE_LENGTH : 0
      const end = at + header + size + CRC_LENGTH + signature

      if (end > bytes.length) {
        break
      }

      const fields = bytes.subarray(at + (isV2 ? 5 : 3), at + header)
      const [system, component, low, middle = 0, high = 0] = fields
      const id = low | (middle << 8) | (high << 16)
      const format = FORMATS.get(id)

      if (format) {
        const crcAt = at + header + size
        const crc = bytes[crcAt] | (bytes[crcAt + 1] << 8)

        if (crc !== checksum(bytes.subarray(at + 1, crcAt), format.seed)) {
          at++
          continue
        }

        const payload = new Uint8Array(Math.max(size, format.length))

        payload.set(bytes.subarray(at + header, crcAt))
        messages.push({ id, system, component, payload: new DataView(payload.buffer) })
      }

      at = end
    }

    this.rest = bytes.slice(at)

    return messages
  }
}

/** The autopilot of a heartbeat. Null for other messages, and for a gimbal or a radio. */
export function readAutopilot({ id, payload }: Message) {
  const autopilot = id === MESSAGE.heartbeat ? payload.getUint8(5) : AUTOPILOT.none

  return autopilot === AUTOPILOT.none ? null : autopilot
}
