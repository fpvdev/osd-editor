/** The part of SerialPort from the Web Serial API that is used here. */
export interface Port {
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
  open: (options: { baudRate: number; bufferSize?: number }) => Promise<void>
  close: () => Promise<void>
}

export class ConnectionError extends Error {}

export const DISCONNECTED = 'The flight controller is disconnected.'

const BUFFER_SIZE = 32768

export const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** An open serial port. */
export class Connection {
  readonly port: Port
  isClosed = false
  onData: ((data: Uint8Array) => void) | null = null
  /** Called when the connection is over for any reason. */
  onEnd: (() => void) | null = null
  /** Called when the port is gone, but not after close. */
  onLost: (() => void) | null = null
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private readonly reading: Promise<void>

  private constructor(port: Port) {
    this.port = port
    this.reading = this.read()
  }

  static async open(port: Port, baudRate: number) {
    try {
      await port.open({ baudRate, bufferSize: BUFFER_SIZE })
    } catch {
      throw new ConnectionError(
        'The port is busy. Close the configurator, Mission Planner and other programs that use it.',
      )
    }

    return new Connection(port)
  }

  /** Does not wait: a port that takes no data must not stop everything. */
  send(data: Uint8Array) {
    this.checkOpen()
    this.writer ??= this.port.writable?.getWriter() ?? null
    this.writer?.write(data).catch(() => {})
  }

  async close() {
    if (this.isClosed) {
      return
    }

    this.end()
    await this.reader?.cancel().catch(() => {})
    await this.reading
    await this.port.close().catch(() => {})
  }

  checkOpen() {
    if (this.isClosed) {
      throw new ConnectionError(DISCONNECTED)
    }
  }

  private end() {
    this.isClosed = true
    void this.writer?.abort().catch(() => {})
    this.writer?.releaseLock()
    this.writer = null
    this.onEnd?.()
  }

  private async read() {
    // A new stream replaces the one that failed, until the port is gone.
    while (this.port.readable && !this.isClosed) {
      const hasEnded = await this.readStream(this.port.readable)

      if (hasEnded) {
        break
      }

      await pause(10)
    }

    if (this.isClosed) {
      return
    }

    this.end()
    void this.port.close().catch(() => {})
    this.onLost?.()
  }

  /** Returns false when the stream has failed. */
  private async readStream(stream: ReadableStream<Uint8Array>) {
    this.reader = stream.getReader()

    try {
      let chunk = await this.reader.read()

      while (!chunk.done) {
        this.onData?.(chunk.value)
        chunk = await this.reader.read()
      }

      return true
    } catch {
      return false
    } finally {
      this.reader.releaseLock()
    }
  }
}
