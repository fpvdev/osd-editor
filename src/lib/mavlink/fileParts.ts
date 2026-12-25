/** Operations of the MAVLink file transfer. */
export const FILE = { close: 1, open: 4, read: 5, readAll: 15, ok: 128, fail: 129 }
export const PART_LENGTH = 239
const ERROR_END_OF_FILE = 6

/** Collects the parts of a file. They can come in any order, and some can be lost. */
export class FileParts {
  /** The flight controller sends nothing more until the next request. */
  isStopped = false
  changedAt = 0
  private readonly parts = new Map<number, Uint8Array>()
  private end = Infinity

  get count() {
    return this.parts.size
  }

  get isEndKnown() {
    return this.end !== Infinity
  }

  get isWhole() {
    return this.isEndKnown && this.missing().length === 0
  }

  /** The end of the last part that has come. */
  private get receivedEnd() {
    return (Math.max(-1, ...this.parts.keys()) + 1) * PART_LENGTH
  }

  has(part: number) {
    return this.parts.has(part)
  }

  missing() {
    const count = Math.ceil(Math.min(this.end, this.receivedEnd) / PART_LENGTH)

    return Array.from({ length: count }, (_, part) => part).filter((part) => !this.has(part))
  }

  startWaiting() {
    this.isStopped = false
    this.changedAt = performance.now()
  }

  receive(payload: DataView) {
    const operation = payload.getUint8(6)
    const size = payload.getUint8(7)
    const request = payload.getUint8(8)
    const offset = payload.getUint32(11, true)

    if (request !== FILE.read && request !== FILE.readAll) {
      return
    }

    this.changedAt = performance.now()

    if (operation === FILE.fail) {
      this.isStopped = true

      if (payload.getUint8(15) === ERROR_END_OF_FILE && !this.isEndKnown) {
        this.end = Math.max(offset, this.receivedEnd)
      }

      return
    }

    this.parts.set(offset / PART_LENGTH, new Uint8Array(payload.buffer, 15, size))

    if (size < PART_LENGTH) {
      this.end = offset + size
      this.isStopped = true
    }
  }

  /** Returns everything before the first missing part. */
  join() {
    const bytes = new Uint8Array(this.count * PART_LENGTH)
    let length = 0

    for (let part = 0; this.parts.has(part); part++) {
      const data = this.parts.get(part)!

      bytes.set(data, length)
      length += data.length
    }

    return bytes.subarray(0, length)
  }
}
