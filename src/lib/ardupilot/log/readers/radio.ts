import { indexAt, seriesOf, valueAt } from '../../../log/series'
import type { LogSource } from '../logSource'
import { sentMessages } from '../messages'

/** The OSD gets no more letters of a message. */
const MESSAGE_LENGTH = 50

/** The link to the pilot and the video transmitter. */
export function readRadio({ table, setting }: LogSource) {
  const strength = seriesOf(table('RSSI'), 'RXRSSI')
  const quality = seriesOf(table('RSSI'), 'RXLQ')

  return (time: number) => ({
    rssi: valueAt(strength, time, 0),
    linkQuality: valueAt(quality, time, -1),
    radioPower: 0,
    radioRssi: -1,
    radioSnr: -128,
    radioAntenna: -1,
    radioQuality: -1,
    radioMode: 0,
    vtxPower: setting('VTX_POWER'),
    isVtxInPit: (setting('VTX_OPTIONS') & 1) !== 0,
    isVtxReady: true,
  })
}

/** What the channels of the radio receive. */
export function readChannels({ table }: LogSource) {
  const tables = [table('RCIN'), table('RCI2')]

  return (channel: number, time: number) => {
    const column = tables.map((records) => seriesOf(records, `C${channel}`))

    return valueAt(column.find(({ times }) => times.length > 0) ?? column[0], time, 0)
  }
}

/** The messages for the pilot. */
export function readMessages({ table }: LogSource) {
  const messages = sentMessages(table('MSG'))

  return (time: number) => {
    const i = indexAt(messages.times, time)

    if (i < 0) {
      return { message: '', messageAge: Infinity }
    }

    return {
      message: messages.texts.Message[i].slice(0, MESSAGE_LENGTH),
      messageAge: Math.floor((time - messages.times[i]) * 1000),
    }
  }
}
