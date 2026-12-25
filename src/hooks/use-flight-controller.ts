import { useCallback, useEffect, useRef, useState } from 'react'
import type { ParamChange } from '@/lib/ardupilot/device'
import type { Params } from '@/lib/ardupilot/params'
import {
  ConnectionError,
  FlightController,
  type Port,
  type WriteFailure,
} from '@/lib/mavlink/flight-controller'

interface UsbPort extends Port {
  getInfo: () => { usbVendorId?: number; usbProductId?: number }
}

interface Serial {
  requestPort: () => Promise<UsbPort>
  getPorts: () => Promise<UsbPort[]>
}

const getSerial = () => (navigator as { serial?: Serial }).serial

export const canConnect = () => getSerial() !== undefined

export const STATUS_LABELS = {
  connecting: 'Connecting',
  reading: 'Reading parameters',
  writing: 'Writing',
  restarting: 'Restarting the flight controller',
}

export interface DeviceParams {
  params: Params
  /** Older firmware does not send them. */
  defaults: Params | undefined
  board: string | null
}

export interface WriteResult {
  written: number
  failures: WriteFailure[]
  needsRestart: boolean
}

interface State {
  status: 'off' | 'connecting' | 'reading' | 'writing' | 'restarting' | 'ready'
  /** From 0 to 1, or null when it is unknown. */
  progress: number | null
  /** What the flight controller has. */
  params: Params | null
  error: string | null
  result: WriteResult | null
}

const OFF: State = { status: 'off', progress: null, params: null, error: null, result: null }

const WRITES_AT_ONCE = 5

export function useFlightController() {
  const [state, setState] = useState(OFF)
  const controller = useRef<FlightController | null>(null)
  const port = useRef<UsbPort | null>(null)
  const abort = useRef(new AbortController())

  const update = (changes: Partial<State>) => setState((current) => ({ ...current, ...changes }))

  const cancel = useCallback(() => {
    abort.current.abort()
    void controller.current?.close()
    controller.current = null
    setState(OFF)
  }, [])

  useEffect(() => cancel, [cancel])

  const use = (connected: FlightController) => {
    port.current = connected.port as UsbPort
    controller.current = connected
    connected.onClose = () => {
      if (controller.current !== connected) return
      controller.current = null
      setState((current) => ({ ...OFF, error: current.error }))
    }
  }

  const read = async (connected: FlightController) => {
    update({ status: 'reading', progress: 0 })
    const { params, defaults } = await connected.readParams((done, total) =>
      update({ progress: total ? done / total : 0 }),
    )
    update({ status: 'ready', progress: null, params })
    return { params, defaults }
  }

  /** Runs one operation. Returns null when it fails, or when the user has canceled it. */
  const run = async <T>(operation: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
    abort.current = new AbortController()
    const { signal } = abort.current
    try {
      return await operation(signal)
    } catch (cause) {
      if (signal.aborted) return null
      const isOpen = controller.current?.isClosed === false
      const error =
        cause instanceof ConnectionError ? cause.message : 'The connection to the port failed.'
      if (!isOpen) controller.current = null
      setState((current) => ({
        ...(isOpen ? current : OFF),
        status: isOpen && current.params ? 'ready' : 'off',
        progress: null,
        error,
      }))
      return null
    }
  }

  const connect = async (): Promise<DeviceParams | null> => {
    update({ error: null, result: null })
    if (!controller.current) {
      // It fails when the user closes the list of ports.
      port.current =
        (await getSerial()
          ?.requestPort()
          .catch(() => null)) ?? null
      if (!port.current) return null
    }
    return run(async (signal) => {
      if (!controller.current) {
        update({ status: 'connecting' })
        use(await FlightController.connect(port.current!, signal))
      }
      const connected = controller.current!
      return { ...(await read(connected)), board: connected.board }
    })
  }

  /** Returns whether all changes are written. Even a failed write gives what was confirmed. */
  const write = (
    changes: ParamChange[],
    needsRestart: (name: string) => boolean,
    onConfirmed?: (written: Params) => void,
  ) =>
    run(async () => {
      const connected = controller.current
      if (!connected || !state.params) return false
      update({ status: 'writing', progress: 0, error: null, result: null })
      const params = new Map(state.params)
      const confirmed = new Map<string, number>()
      const result: WriteResult = {
        written: 0,
        failures: [],
        needsRestart: state.result?.needsRestart ?? false,
      }
      const queue = [...changes]
      const writeNext = async () => {
        for (let change = queue.shift(); change; change = queue.shift()) {
          const { name, from, to } = change
          const failure = await connected.setParam(name, to)
          if (failure?.actual === null && from !== undefined) {
            throw new ConnectionError(
              'The flight controller does not confirm the changes. Try again.',
            )
          }
          if (failure) result.failures.push(failure)
          else {
            params.set(name, to)
            confirmed.set(name, to)
            result.written++
            if (needsRestart(name)) result.needsRestart = true
          }
          update({ progress: (result.written + result.failures.length) / changes.length })
        }
      }
      try {
        const writers = Array.from({ length: WRITES_AT_ONCE }, writeNext)
        await Promise.all(writers).catch(async (cause) => {
          queue.length = 0
          await Promise.allSettled(writers)
          throw cause
        })
      } finally {
        if (confirmed.size > 0) onConfirmed?.(confirmed)
        if (!connected.isClosed) update({ status: 'ready', progress: null, params, result })
      }
      return result.failures.length === 0
    })

  const restart = () =>
    run(async (signal) => {
      const connected = controller.current
      if (!connected) return
      update({ status: 'restarting', progress: null, error: null, result: null })
      // The port disappears during the restart.
      connected.onClose = null
      const { usbVendorId, usbProductId } = port.current!.getInfo()
      const findPorts = async () => {
        const ports = (await getSerial()?.getPorts()) ?? []
        return ports.filter((port) => {
          const info = port.getInfo()
          return info.usbVendorId === usbVendorId && info.usbProductId === usbProductId
        })
      }
      const next = await connected.restart(findPorts, signal)
      use(next)
      await read(next)
    })

  return {
    ...state,
    isBusy: state.status !== 'off' && state.status !== 'ready',
    connect,
    cancel,
    write,
    restart,
  }
}

export type FlightControllerState = ReturnType<typeof useFlightController>
