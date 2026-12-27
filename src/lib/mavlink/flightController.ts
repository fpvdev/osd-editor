import { ConnectionError, DISCONNECTED, pause, type Connection } from '../device/connection'
import { toSource, type ParamChange, type Reading, type WriteFailure } from '../device/reading'

import { FILE, FileParts, PART_LENGTH } from './fileParts'
import { AUTOPILOT, FrameReader, MESSAGE, readAutopilot, writeFrame, type Message } from './frames'
import { readParamFile, shorten } from './paramFile'

const ARMED = 0x80
const COMMAND_REBOOT = 246
const RESULT_ACCEPTED = 0
const TYPE_FLOAT = 9
const BY_NAME = -1
const NAME_LENGTH = 16
const TEXT_LENGTH = 50
/** "MatekF405-TE 00330040 3233510D 38393731": the board and the serial number of its chip. */
const BOARD_TEXT = /^(.+) [\dA-F]{8} [\dA-F]{8} [\dA-F]*$/

/** Older firmware cannot add the default values. */
const FILE_NAMES = ['@PARAM/param.pck?withdefaults=1', '@PARAM/param.pck']
const PARTS_AT_ONCE = 4
const FILE_TRIES = 3
const FILE_SILENCE_MS = 1500

const ANSWER_MS = 700
const LOST_MS = 5000
const SILENCE_MS = 1500
const MAX_TRIES = 5
const MAX_SILENCES = 10
const MISSING_AT_ONCE = 20
const writeName = (payload: DataView, offset: number, name: string) => {
  for (let i = 0; i < name.length; i++) {
    payload.setUint8(offset + i, name.charCodeAt(i))
  }
}

function readText(payload: DataView, offset: number, length: number) {
  let name = ''

  for (let i = 0; i < length; i++) {
    const code = payload.getUint8(offset + i)

    if (code === 0) {
      break
    }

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

const WRITES_AT_ONCE = 5

/** Talks to ArduPilot over a serial port. It sends no heartbeats, so it starts no failsafe. */
export class FlightController {
  readonly firmware = 'ardupilot'
  readonly connection: Connection
  private isArmed = false
  /** Comes while the parameters are read. */
  private board: string | null = null
  private system = 1
  private component = 1
  private sequence = 0
  private fileSequence = 0
  private heardAt = 0
  private readonly listeners = new Set<(message: Message | null) => void>()

  /** The heartbeat tells the address of the flight controller. */
  constructor(connection: Connection, heartbeat: Message) {
    const frames = new FrameReader()

    this.connection = connection
    this.receive(heartbeat)

    connection.onData = (data) => {
      for (const message of frames.push(data)) {
        this.receive(message)
      }
    }

    connection.onEnd = () => {
      for (const listener of this.listeners) {
        listener(null)
      }
    }
  }

  close() {
    return this.connection.close()
  }

  async read(onProgress: (progress: number | null) => void): Promise<Reading> {
    const { params, defaults } = await this.readParams((done, total) =>
      onProgress(total ? done / total : 0),
    )

    return {
      firmware: 'ardupilot',
      board: this.board,
      source: toSource(params),
      params,
      defaults,
    }
  }

  /** Reads all parameters, not only the ones of the OSD, so that they can be saved as a file. */
  private async readParams(onProgress: (done: number, total: number) => void) {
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
    if (!(await this.openFile())) {
      return null
    }

    const parts = new FileParts()

    const listen = (message: Message | null) => {
      if (message?.id === MESSAGE.fileTransfer) {
        parts.receive(message.payload)
      }
    }

    this.listeners.add(listen)

    try {
      await this.receiveParts(parts, onProgress)
    } finally {
      this.listeners.delete(listen)

      if (!this.connection.isClosed) {
        this.sendFile(FILE.close, 0, 0)
      }
    }

    const { params, defaults, count } = readParamFile(parts.join())

    return parts.isWhole && params.size >= count ? { params, defaults } : null
  }

  private async openFile() {
    await this.askFile(FILE.close, '')

    for (const name of FILE_NAMES) {
      if (await this.askFile(FILE.open, name)) {
        return true
      }
    }

    return false
  }

  /** Asks for the parts until the file is whole, or until several requests in a row give nothing. */
  private async receiveParts(parts: FileParts, onProgress: (done: number, total: number) => void) {
    let failedTries = 0

    while (!parts.isWhole && failedTries < FILE_TRIES) {
      const countBefore = parts.count
      const isAnswered = this.requestParts(parts)

      while (!isAnswered() && performance.now() - parts.changedAt < FILE_SILENCE_MS) {
        await pause(50)
        this.connection.checkOpen()
        const { params, count } = readParamFile(parts.join())

        onProgress(params.size, count)
      }

      failedTries = parts.count > countBefore ? 0 : failedTries + 1
    }
  }

  /** Returns a function that tells whether everything has come. */
  private requestParts(parts: FileParts) {
    const missing = parts.missing()
    const wanted = missing.slice(0, PARTS_AT_ONCE)

    parts.startWaiting()

    if (parts.isEndKnown) {
      for (const part of wanted) {
        this.sendFile(FILE.read, part * PART_LENGTH, PART_LENGTH)
      }
    } else {
      const first = missing[0] ?? parts.count

      this.sendFile(FILE.readAll, first * PART_LENGTH, PART_LENGTH)
    }

    return () => parts.isStopped || (parts.isEndKnown && wanted.every((part) => parts.has(part)))
  }

  private async askFile(operation: number, name: string) {
    for (let i = 0; i < FILE_TRIES; i++) {
      const answer = this.waitFor(({ id, payload }) => {
        if (id !== MESSAGE.fileTransfer || payload.getUint8(8) !== operation) {
          return null
        }

        return { isDone: payload.getUint8(6) === FILE.ok }
      }, ANSWER_MS)

      this.sendFile(operation, 0, name.length, name)
      const result = await answer

      if (result) {
        return result.isDone
      }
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
      if (message?.id !== MESSAGE.paramValue) {
        return
      }

      const { name, value, count, index } = readParam(message)

      if (index >= count) {
        return
      }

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
        this.connection.checkOpen()
        onProgress(seen.size, total)

        if (performance.now() - changedAt < SILENCE_MS) {
          continue
        }

        silences = seen.size > known ? 1 : silences + 1
        known = seen.size

        if (silences > MAX_SILENCES) {
          throw new ConnectionError('The flight controller does not send its parameters.')
        }

        changedAt = performance.now()

        if (total === 0) {
          this.requestList()
        }

        this.requestMissing(seen, total)
      }
    } finally {
      this.listeners.delete(listen)
    }

    return params
  }

  private requestMissing(seen: ReadonlySet<number>, total: number) {
    const missing = Array.from({ length: total }, (_, index) => index).filter(
      (index) => !seen.has(index),
    )

    for (const index of missing.slice(0, MISSING_AT_ONCE)) {
      this.requestParam(index, '')
    }
  }

  /** Sets a parameter. Returns null when the flight controller confirms the value. */
  async setParam(name: string, value: number): Promise<WriteFailure | null> {
    let actual: number | null = null

    for (let i = 0; i < MAX_TRIES; i++) {
      if (this.isArmed) {
        throw new ConnectionError('The vehicle is armed. Disarm it to write.')
      }

      if (performance.now() - this.heardAt > LOST_MS) {
        throw new ConnectionError('The flight controller stopped answering. Connect it again.')
      }

      const answer = this.waitFor((message) => {
        if (message.id === MESSAGE.paramError) {
          return readText(message.payload, 4, NAME_LENGTH) === name ? { isDone: false } : null
        }

        if (message.id !== MESSAGE.paramValue) {
          return null
        }

        const param = readParam(message)

        if (param.name !== name) {
          return null
        }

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
      if (i > 0) {
        this.requestParam(BY_NAME, name)
      }

      const result = await answer

      if (result?.isDone) {
        return null
      }

      if (result) {
        break
      }
    }

    return { name, actual }
  }

  /** Writes several parameters at once. When one of them fails for good, no new ones are started. */
  async setParams(
    changes: ParamChange[],
    onDone: (change: ParamChange, failure: WriteFailure | null) => void,
  ) {
    const queue = [...changes]

    const writeQueue = async () => {
      for (let change = queue.shift(); change; change = queue.shift()) {
        const failure = await this.setParam(change.name, change.to)

        if (failure?.actual === null && change.from !== undefined) {
          throw new ConnectionError(
            'The flight controller does not confirm the changes. Try again.',
          )
        }

        onDone(change, failure)
      }
    }

    const stopAll = (cause: unknown) => {
      queue.length = 0
      throw cause
    }

    const writers = Array.from({ length: WRITES_AT_ONCE }, () => writeQueue().catch(stopAll))
    const results = await Promise.allSettled(writers)
    const failed = results.find((result) => result.status === 'rejected')

    if (failed) {
      throw failed.reason
    }
  }

  /** Restarts the flight controller, which ends the connection. */
  async restart() {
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

  private send(id: number, fill: (payload: DataView) => void) {
    this.connection.send(writeFrame(id, this.sequence++, fill))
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

        if (message && result === null) {
          return
        }

        stop()

        if (message) {
          resolve(result)
        } else {
          reject(new ConnectionError(DISCONNECTED))
        }
      }

      const timer = setTimeout(() => {
        stop()
        resolve(null)
      }, ms)

      this.listeners.add(listen)
    })
  }

  private receive(message: Message) {
    this.heardAt = performance.now()

    if (readAutopilot(message) === AUTOPILOT.ardupilot) {
      this.system = message.system
      this.component = message.component
      this.isArmed = (message.payload.getUint8(6) & ARMED) !== 0
    }

    if (message.id === MESSAGE.statusText) {
      const text = readText(message.payload, 1, TEXT_LENGTH)

      this.board = BOARD_TEXT.exec(text)?.[1] ?? this.board
    }

    for (const listener of this.listeners) {
      listener(message)
    }
  }
}
