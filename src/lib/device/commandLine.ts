import { BETAFLIGHT_CLI } from '../betaflight/file'
import { firmwareName, readCommands } from '../cli'
import { INAV_CLI } from '../inav/file'
import { firmwareLabel } from '../symbols'
import type { Values } from '../values'

import { ConnectionError, DISCONNECTED, type Connection } from './connection'
import type { ParamChange, Reading } from './reading'

const FORMATS = { inav: INAV_CLI, betaflight: BETAFLIGHT_CLI }

export type CliFirmware = keyof typeof FORMATS

const PROMPT = /\n# $/
const ERROR = /###\s*ERROR/
const REBOOTING = 'Rebooting'

const ENTER_MS = 2500
/** A dump comes without long pauses, but it can take a while to begin. */
const SILENCE_MS = 4000
const REBOOT_MS = 5000
const EXIT_MS = 1000

/** The board from "board_name MATEKF405" of Betaflight or "# INAV/MATEKF405" of INAV. */
const BOARD = /^(?:board_name |# INAV\/)(\S+)/m

/** The settings that the flight controller has, without the defaults of the others. */
function readSettings(firmware: CliFirmware, source: string): Values {
  const names = readCommands(source)

  return new Map([...FORMATS[firmware].format.parse(source)].filter(([name]) => names.has(name)))
}

/**
 * Talks to the command line of INAV or Betaflight. While it is open the motors cannot be armed, and
 * the flight controller restarts when it is closed.
 */
export class CommandLine {
  readonly connection: Connection
  firmware: CliFirmware = 'betaflight'
  private text = ''
  private count = 0
  private hasLeft = false
  private readonly watchers = new Set<() => void>()

  private constructor(connection: Connection) {
    this.connection = connection

    connection.onData = (data) => {
      this.text += Array.from(data, (code) => String.fromCharCode(code)).join('')
      this.notify()
    }

    connection.onEnd = () => this.notify()
  }

  /** The command line can be open already, when the page was closed without leaving it. */
  static async open(connection: Connection, isOpen: boolean) {
    const line = new CommandLine(connection)

    // The end of the line finishes what has been typed before.
    line.send(isOpen ? '\n' : '#')

    if (!(await line.waitFor(() => PROMPT.test(line.text), ENTER_MS))) {
      throw new ConnectionError(
        'The flight controller does not open its command line. Disarm it and try again.',
      )
    }

    const name = firmwareName(await line.run('version'))

    if (!name) {
      throw new ConnectionError('This firmware is not supported.')
    }

    line.firmware = name

    return line
  }

  async read(onProgress: (progress: number | null) => void): Promise<Reading> {
    onProgress(null)
    const source = await this.run('dump')

    return {
      firmware: this.firmware,
      board: BOARD.exec(source)?.[1] ?? firmwareLabel(this.firmware),
      source,
      params: readSettings(this.firmware, source),
    }
  }

  /** Changes the settings until the next restart. Save keeps them. */
  async change(changes: ParamChange[], onProgress: (progress: number) => void) {
    const { command } = FORMATS[this.firmware]
    const rejected: string[] = []

    for (const [index, { name, to }] of changes.entries()) {
      if (ERROR.test(await this.run(command(name, to)))) {
        rejected.push(name)
      }

      onProgress((index + 1) / changes.length)
    }

    if (rejected.length > 0) {
      throw new ConnectionError(
        `Nothing is saved, because the flight controller does not accept: ${rejected.join(', ')}.`,
      )
    }
  }

  /** Leaves the command line, which forgets the changes that are not saved. */
  async close() {
    if (!this.connection.isClosed && !this.hasLeft) {
      this.hasLeft = true
      this.send('exit\n')
      await this.waitForReboot(EXIT_MS)
    }

    await this.connection.close()
  }

  /** Saves the settings and restarts the flight controller, which ends the connection. */
  async save() {
    this.send('save\n')
    this.hasLeft = await this.waitForReboot(REBOOT_MS)

    if (!this.hasLeft) {
      throw new ConnectionError('The flight controller did not save the settings.')
    }

    await this.connection.close()
  }

  private notify() {
    for (const watcher of this.watchers) {
      watcher()
    }
  }

  private send(text: string) {
    this.text = ''
    this.connection.send(new TextEncoder().encode(text))
  }

  /**
   * Returns the answer to a command. A dump has lines that look like the prompt, so a comment is
   * sent after the command, and its echo tells that the answer is over.
   */
  private async run(command: string) {
    const mark = `#end${this.count++}`
    const end = new RegExp(`\\n# ${mark}\\s*\\n# $`)

    this.send(`${command}\n${mark}\n`)

    if (!(await this.waitFor(() => end.test(this.text), SILENCE_MS))) {
      this.connection.checkOpen()
      throw new ConnectionError('The flight controller stopped answering. Connect it again.')
    }

    const answer = this.text.replace(end, '').replaceAll('\r\n', '\n')

    return answer.slice(answer.indexOf('\n') + 1)
  }

  /** The port can disappear before the last words come. */
  private waitForReboot(ms: number) {
    return this.waitFor(() => this.text.includes(REBOOTING) || this.connection.isClosed, ms)
  }

  /** Returns false when nothing has come for a while. */
  private waitFor(isDone: () => boolean, silence: number) {
    return new Promise<boolean>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>

      const finish = () => {
        clearTimeout(timer)
        this.watchers.delete(check)
      }

      const check = () => {
        clearTimeout(timer)

        if (isDone()) {
          finish()
          resolve(true)
        } else if (this.connection.isClosed) {
          finish()
          reject(new ConnectionError(DISCONNECTED))
        } else {
          timer = setTimeout(() => {
            finish()
            resolve(false)
          }, silence)
        }
      }

      this.watchers.add(check)
      check()
    })
  }
}
