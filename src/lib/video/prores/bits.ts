/** Writes numbers of any number of bits one after another. */
export class BitWriter {
  private bytes = new Uint8Array(1024)
  private length = 0
  private current = 0
  private free = 8

  put(value: number, count: number) {
    let left = count

    while (left > 0) {
      const taken = Math.min(this.free, left)

      this.current = (this.current << taken) | ((value >>> (left - taken)) & ((1 << taken) - 1))
      this.free -= taken
      left -= taken

      if (this.free === 0) {
        this.push()
      }
    }
  }

  private push() {
    if (this.length === this.bytes.length) {
      const larger = new Uint8Array(this.length * 2)

      larger.set(this.bytes)
      this.bytes = larger
    }

    this.bytes[this.length] = this.current
    this.length++
    this.current = 0
    this.free = 8
  }

  /** Fills the last byte up with zeros and begins anew. */
  finish() {
    if (this.free < 8) {
      this.put(0, this.free)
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

  if (value < switchValue) {
    bits.put(0, value >> riceOrder)
    bits.put(1, 1)
    bits.put(value, riceOrder)

    return
  }

  const rest = value - switchValue + (1 << golombOrder)
  const exponent = 31 - Math.clz32(rest)

  bits.put(0, exponent - golombOrder + switchBits)
  bits.put(rest, exponent + 1)
}
