const START_SIZE = 1024

/** Writes numbers of any number of bits one after another. */
export class BitWriter {
  private bytes = new Uint8Array(START_SIZE)
  private length = 0
  /** Its lowest bits wait until they fill a byte. */
  private current = 0
  private waiting = 0

  /** Takes up to 25 bits, as fewer than 8 can wait and all have to fit into 32. */
  put(value: number, count: number) {
    this.current = (this.current << count) | (value & ((1 << count) - 1))
    this.waiting += count

    while (this.waiting >= 8) {
      this.waiting -= 8
      this.push(this.current >>> this.waiting)
    }
  }

  private push(byte: number) {
    if (this.length === this.bytes.length) {
      const larger = new Uint8Array(this.length * 2)

      larger.set(this.bytes)
      this.bytes = larger
    }

    this.bytes[this.length] = byte
    this.length++
  }

  /** Fills the last byte up with zeros and begins anew. */
  finish() {
    if (this.waiting > 0) {
      this.put(0, 8 - this.waiting)
    }

    const written = this.bytes.slice(0, this.length)

    this.length = 0

    return written
  }
}

/**
 * Writes a number with a code of ProRes. Small numbers have a Rice code, and others have an
 * exponential Golomb code. A codebook has the orders of both and the number where they change.
 */
export function putCode(bits: BitWriter, codebook: number, value: number) {
  const riceOrder = codebook >> 5
  const golombOrder = (codebook >> 2) & 7
  const switchBits = (codebook & 3) + 1
  const switchValue = switchBits << riceOrder

  // Both codes begin with zeros, which are the empty high bits of the number.
  if (value < switchValue) {
    const one = 1 << riceOrder

    bits.put(one | (value & (one - 1)), (value >> riceOrder) + 1 + riceOrder)

    return
  }

  const rest = value - switchValue + (1 << golombOrder)
  const exponent = 31 - Math.clz32(rest)

  bits.put(rest, exponent - golombOrder + switchBits + exponent + 1)
}
