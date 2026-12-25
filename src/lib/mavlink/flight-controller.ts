import { FrameReader, MESSAGE, writeFrame, type Message } from './frames'
import { readParamFile, shorten } from './param-file'

/** The part of SerialPort from the Web Serial API that is used here. */
export interface Port {
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
  open: (options: { baudRate: number; bufferSize?: number }) => Promise<void>
  close: () => Promise<void>
}

export class ConnectionError extends Error {}

export interface WriteFailure {
  name: string
  /** What the flight controller has now. Null when it does not answer. */
  actual: number | null
}

/** USB ignores the speed, and radio modems mostly have the second one. */
const BAUD_RATES = [115200, 57600]
const BUFFER_SIZE = 32768

const ARDUPILOT = 3
const NO_AUTOPILOT = 8
const ARMED = 0x80
const COMMAND_REBOOT = 246
const RESULT_ACCEPTED = 0
const TYPE_FLOAT = 9
const BY_NAME = -1
const NAME_LENGTH = 16
const TEXT_LENGTH = 50
/** "MatekF405-TE 00330040 3233510D 38393731": the board and the serial number of its chip. */
const BOARD_TEXT = /^(.+) [\dA-F]{8} [\dA-F]{8} [\dA-F]*$/

const FILE = { close: 1, open: 4, read: 5, readAll: 15, ok: 128, fail: 129 }
/** Older firmware cannot add the default values. */
const FILE_NAMES = ['@PARAM/param.pck?withdefaults=1', '@PARAM/param.pck']
const FILE_ERROR_END = 6
const CHUNK_LENGTH = 239
const CHUNKS_AT_ONCE = 4
const FILE_TRIES = 3
const FILE_SILENCE_MS = 1500

const HEARTBEAT_MS = 3500
const ANSWER_MS = 700
const LOST_MS = 5000
const SILENCE_MS = 1500
const MAX_TRIES = 5
const MAX_SILENCES = 10
const MISSING_AT_ONCE = 20
const RESTART_MS = 40000
const RESTART_PAUSE_MS = 1500

const DISCONNECTED = 'The flight controller is disconnected.'

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const writeName = (payload: DataView, offset: number, name: string) => {
  for (let i = 0; i < name.length; i++) payload.setUint8(offset + i, name.charCodeAt(i))
}

function readText(payload: DataView, offset: number, length: number) {
  let name = ''
  for (let i = 0; i < length; i++) {
    const code = payload.getUint8(offset + i)
    if (code === 0) break
    name += String.fromCharCode(code)
  }
  return name
}

function readParam({ payload }: Message) {
  return {
    name: readText(payload, 8, NAME_LENGTH),
    value: shorten(payload.getFloat32(0, true)),
    count: payload.getUint16(4, true),
    index: payload.getUint16(6, true),
  }
}

const isSame = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 1e-6

/** Talks to ArduPilot over a serial port. It sends no heartbeats, so it starts no failsafe. */
export class FlightController {
  readonly port: Port
  isArmed = false
  /** Comes while the parameters are read. */
  board: string | null = null
  isClosed = false
  onClose: (() => void) | null = null
  private system = 1
  private component = 1
  private sequence = 0
  private fileSequence = 0
  private heardAt = 0
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null
  private autopilot: number | null = null
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null
  private readonly listeners = new Set<(message: Message | null) => void>()
  private readonly reading: Promise<void>

  private constructor(port: Port) {
    this.port = port
    this.reading = this.read()
  }

  static async connect(port: Port, signal?: AbortSignal): Promise<FlightController> {
    for (const baudRate of BAUD_RATES) {
      try {
        await port.open({ baudRate, bufferSize: BUFFER_SIZE })
      } catch {
        throw new ConnectionError(
          'The port is busy. Close Mission Planner, QGroundControl and other programs that use it.',
        )
      }
      const controller = new FlightController(port)
      const stop = () => void controller.close()
      signal?.addEventListener('abort', stop)
      try {
        // Heartbeats of a gimbal or a radio do not count.
        await controller.waitFor(() => controller.autopilot, HEARTBEAT_MS)
        if (controller.autopilot === ARDUPILOT) return controller
      } finally {
        signal?.removeEventListener('abort', stop)
      }
      await controller.close()
      signal?.throwIfAborted()
      if (controller.autopilot !== null) {
        throw new ConnectionError('This flight controller does not run ArduPilot.')
      }
    }
    throw new ConnectionError(
      'There is no answer. If the flight controller shows two ports, try the other one.',
    )
  }

  async close() {
    if (this.isClosed) return
    this.end()
    this.releaseWriter()
    await this.reader?.cancel().catch(() => {})
    await this.reading
    await this.port.close().catch(() => {})
  }

  /** Reads all parameters, not only the ones of the OSD, so that they can be saved as a file. */
  async readParams(onProgress: (done: number, total: number) => void) {
    return (
      (await this.readFile(onProgress)) ?? {
        params: await this.readList(onProgress),
        defaults: undefined,
      }
    )
  }

  /**
   * Reads all parameters as one file, which takes seconds. The list takes up to a minute. Returns
   * null when the firmware cannot send files.
   */
  private async readFile(onProgress: (done: number, total: number) => void) {
    const chunks = new Map<number, Uint8Array>()
    let end = Infinity
    let isEnded = false
    let changedAt = 0
    const received = () => (Math.max(-1, ...chunks.keys()) + 1) * CHUNK_LENGTH
    const missing = () => {
      const result: number[] = []
      const last = Math.min(end, received())
      for (let i = 0; i * CHUNK_LENGTH < last; i++) if (!chunks.has(i)) result.push(i)
      return result
    }
    const listen = (message: Message | null) => {
      if (message?.id !== MESSAGE.fileTransfer) return
      const { payload } = message
      const [operation, size, request] = [6, 7, 8].map((at) => payload.getUint8(at))
      if (request !== FILE.read && request !== FILE.readAll) return
      const offset = payload.getUint32(11, true)
      changedAt = performance.now()
      if (operation === FILE.fail) {
        isEnded = true
        const isEnd = payload.getUint8(15) === FILE_ERROR_END
        if (isEnd && end === Infinity) end = Math.max(offset, received())
        return
      }
      chunks.set(offset / CHUNK_LENGTH, new Uint8Array(payload.buffer, 15, size))
      if (size < CHUNK_LENGTH) {
        end = offset + size
        isEnded = true
      }
    }
    const join = () => {
      const bytes = new Uint8Array(chunks.size * CHUNK_LENGTH)
      let length = 0
      for (let i = 0; chunks.has(i); i++) {
        bytes.set(chunks.get(i)!, length)
        length += chunks.get(i)!.length
      }
      return readParamFile(bytes.subarray(0, length))
    }

    await this.askFile(FILE.close, '')
    let isOpen = false
    for (const name of FILE_NAMES) isOpen ||= await this.askFile(FILE.open, name)
    if (!isOpen) return null
    this.listeners.add(listen)
    try {
      let known = 0
      for (let tries = 0; tries < FILE_TRIES; tries++) {
        const gaps = missing()
        if (end !== Infinity && gaps.length === 0) break
        if (chunks.size > known) tries = 0
        known = chunks.size
        isEnded = false
        changedAt = performance.now()
        if (end === Infinity) {
          const first = gaps[0] ?? chunks.size
          this.sendFile(FILE.readAll, first * CHUNK_LENGTH, CHUNK_LENGTH)
        } else {
          for (const i of gaps.slice(0, CHUNKS_AT_ONCE)) {
            this.sendFile(FILE.read, i * CHUNK_LENGTH, CHUNK_LENGTH)
          }
        }
        const isWaiting = () =>
          end === Infinity || gaps.slice(0, CHUNKS_AT_ONCE).some((i) => !chunks.has(i))
        while (!isEnded && isWaiting() && performance.now() - changedAt < FILE_SILENCE_MS) {
          await pause(50)
          this.checkOpen()
          const { params, count } = join()
          onProgress(params.size, count)
        }
      }
      const { params, defaults, count } = join()
      const isWhole = end !== Infinity && missing().length === 0 && params.size >= count
      return isWhole ? { params, defaults } : null
    } finally {
      this.listeners.delete(listen)
      if (!this.isClosed) this.sendFile(FILE.close, 0, 0)
    }
  }

  private async askFile(operation: number, name: string) {
    for (let i = 0; i < FILE_TRIES; i++) {
      const answer = this.waitFor(({ id, payload }) => {
        if (id !== MESSAGE.fileTransfer || payload.getUint8(8) !== operation) return null
        return { isDone: payload.getUint8(6) === FILE.ok }
      }, ANSWER_MS)
      this.sendFile(operation, 0, name.length, name)
      const result = await answer
      if (result) return result.isDone
    }
    return false
  }

  private sendFile(operation: number, offset: number, size: number, name = '') {
    this.send(MESSAGE.fileTransfer, (payload) => {
      payload.setUint8(1, this.system)
      payload.setUint8(2, this.component)
      payload.setUint16(3, (this.fileSequence += 2) & 0xffff, true)
      payload.setUint8(6, operation)
      payload.setUint8(7, size)
      payload.setUint32(11, offset, true)
      writeName(payload, 15, name)
    })
  }

  private async readList(onProgress: (done: number, total: number) => void) {
    const params = new Map<string, number>()
    const seen = new Set<number>()
    let total = 0
    let changedAt = performance.now()
    const listen = (message: Message | null) => {
      if (message?.id !== MESSAGE.paramValue) return
      const { name, value, count, index } = readParam(message)
      if (index >= count) return
      params.set(name, value)
      seen.add(index)
      total = count
      changedAt = performance.now()
    }
    this.listeners.add(listen)
    try {
      this.requestList()
      let silences = 0
      let known = 0
      while (total === 0 || seen.size < total) {
        await pause(100)
        this.checkOpen()
        onProgress(seen.size, total)
        if (performance.now() - changedAt < SILENCE_MS) continue
        silences = seen.size > known ? 1 : silences + 1
        known = seen.size
        if (silences > MAX_SILENCES) {
          throw new ConnectionError('The flight controller does not send its parameters.')
        }
        changedAt = performance.now()
        if (total === 0) this.requestList()
        const missing = Array.from({ length: total }, (_, i) => i).filter((i) => !seen.has(i))
        for (const index of missing.slice(0, MISSING_AT_ONCE)) this.requestParam(index, '')
      }
    } finally {
      this.listeners.delete(listen)
    }
    return params
  }

  /** Sets a parameter. Returns null when the flight controller confirms the value. */
  async setParam(name: string, value: number): Promise<WriteFailure | null> {
    let actual: number | null = null
    for (let i = 0; i < MAX_TRIES; i++) {
      if (this.isArmed) throw new ConnectionError('The vehicle is armed. Disarm it to write.')
      if (performance.now() - this.heardAt > LOST_MS) {
        throw new ConnectionError('The flight controller stopped answering. Connect it again.')
      }
      const answer = this.waitFor((message) => {
        if (message.id === MESSAGE.paramError) {
          return readText(message.payload, 4, NAME_LENGTH) === name ? { isDone: false } : null
        }
        if (message.id !== MESSAGE.paramValue) return null
        const param = readParam(message)
        if (param.name !== name) return null
        actual = param.value
        return isSame(param.value, value) ? { isDone: true } : null
      }, ANSWER_MS)
      this.send(MESSAGE.paramSet, (payload) => {
        payload.setFloat32(0, value, true)
        payload.setUint8(4, this.system)
        payload.setUint8(5, this.component)
        writeName(payload, 6, name)
        payload.setUint8(22, TYPE_FLOAT)
      })
      // A new value is confirmed without a request, and requests are answered slowly.
      if (i > 0) this.requestParam(BY_NAME, name)
      const result = await answer
      if (result?.isDone) return null
      if (result) break
    }
    return { name, actual }
  }

  /** Restarts the flight controller and connects to it again. */
  async restart(findPorts: () => Promise<Port[]>, signal?: AbortSignal): Promise<FlightController> {
    const answer = this.waitFor((message) => {
      const isReboot =
        message.id === MESSAGE.commandAck && message.payload.getUint16(0, true) === COMMAND_REBOOT
      return isReboot ? { result: message.payload.getUint8(2) } : null
    }, ANSWER_MS * 3).catch(() => null)
    this.send(MESSAGE.commandLong, (payload) => {
      payload.setFloat32(0, 1, true)
      payload.setUint16(28, COMMAND_REBOOT, true)
      payload.setUint8(30, this.system)
      payload.setUint8(31, this.component)
    })
    // The port can be gone before the answer comes.
    const ack = await answer
    if (ack && ack.result !== RESULT_ACCEPTED) {
      throw new ConnectionError('The flight controller refused to restart. Is it armed?')
    }
    await this.close()

    const until = performance.now() + RESTART_MS
    while (performance.now() < until) {
      await pause(RESTART_PAUSE_MS)
      signal?.throwIfAborted()
      for (const port of await findPorts()) {
        const controller = await FlightController.connect(port, signal).catch(() => null)
        if (controller) return controller
      }
    }
    throw new ConnectionError('The flight controller did not come back. Connect it again.')
  }

  private requestList() {
    return this.send(MESSAGE.paramRequestList, (payload) => {
      payload.setUint8(0, this.system)
      payload.setUint8(1, this.component)
    })
  }

  private requestParam(index: number, name: string) {
    return this.send(MESSAGE.paramRequestRead, (payload) => {
      payload.setInt16(0, index, true)
      payload.setUint8(2, this.system)
      payload.setUint8(3, this.component)
      writeName(payload, 4, name)
    })
  }

  /** Does not wait: a port that takes no data must not stop everything. */
  private send(id: number, fill: (payload: DataView) => void) {
    this.checkOpen()
    this.writer ??= this.port.writable?.getWriter() ?? null
    this.writer?.write(writeFrame(id, this.sequence++, fill)).catch(() => {})
  }

  private checkOpen() {
    if (this.isClosed) throw new ConnectionError(DISCONNECTED)
  }

  /** Returns the first result that is not null, or null after the time is over. */
  private waitFor<T>(pick: (message: Message) => T | null, ms: number): Promise<T | null> {
    return new Promise((resolve, reject) => {
      const stop = () => {
        clearTimeout(timer)
        this.listeners.delete(listen)
      }
      const listen = (message: Message | null) => {
        const result = message && pick(message)
        if (message && result === null) return
        stop()
        if (message) resolve(result)
        else reject(new ConnectionError(DISCONNECTED))
      }
      const timer = setTimeout(() => {
        stop()
        resolve(null)
      }, ms)
      this.listeners.add(listen)
    })
  }

  private releaseWriter() {
    void this.writer?.abort().catch(() => {})
    this.writer?.releaseLock()
    this.writer = null
  }

  private end() {
    if (this.isClosed) return
    this.isClosed = true
    for (const listener of this.listeners) listener(null)
  }

  private async read() {
    const frames = new FrameReader()
    // A new stream replaces the one that failed, until the port is gone.
    while (this.port.readable && !this.isClosed) {
      this.reader = this.port.readable.getReader()
      try {
        for (;;) {
          const { value, done } = await this.reader.read()
          if (done) break
          for (const message of frames.push(value)) this.receive(message)
        }
        break
      } catch {
        await pause(10)
      } finally {
        this.reader.releaseLock()
      }
    }
    if (this.isClosed) return
    this.end()
    this.releaseWriter()
    void this.port.close().catch(() => {})
    this.onClose?.()
  }

  private receive(message: Message) {
    this.heardAt = performance.now()
    if (message.id === MESSAGE.heartbeat) {
      const autopilot = message.payload.getUint8(5)
      if (autopilot === NO_AUTOPILOT) return
      this.autopilot = autopilot
      this.system = message.system
      this.component = message.component
      this.isArmed = (message.payload.getUint8(6) & ARMED) !== 0
    }
    if (message.id === MESSAGE.statusText) {
      const text = readText(message.payload, 1, TEXT_LENGTH)
      this.board = text.match(BOARD_TEXT)?.[1] ?? this.board
    }
    for (const listener of this.listeners) listener(message)
  }
}
