import type { Adb } from '@yume-chan/adb'

import { GogglesError, type FontFile } from './types'

const UPLOAD = 'upload_'
const DONE = 'DONE'

/** Compares versions like 0.9.147 by their numbers. */
export function isAtLeast(version: string, oldest: string) {
  const [parts, oldestParts] = [version, oldest].map((text) => text.split('.').map(Number))
  const different = oldestParts.findIndex((part, i) => part !== (parts[i] ?? 0))

  return different === -1 || (parts[different] ?? 0) > oldestParts[different]
}

/** Runs a command on the goggles and returns what it prints. */
export const ask = (adb: Adb, command: string) => adb.createSocketAndWait(`shell:${command}`)

async function run(adb: Adb, commands: string[]) {
  const answer = await ask(adb, [...commands, `echo ${DONE}`].join(' && '))

  if (!answer.includes(DONE)) {
    throw new GogglesError('The goggles did not accept the font. Restart them and try again.')
  }
}

async function upload(adb: Adb, folder: string, files: FontFile[]) {
  const { ReadableStream } = await import('@yume-chan/stream-extra')
  const sync = await adb.sync()

  try {
    for (const { path, bytes } of files) {
      const filename = `${folder}/${UPLOAD}${path}`

      const file = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes)
          controller.close()
        },
      })

      await sync.write({ filename, file, permission: 0o644 })
      const { size } = await sync.lstat(filename)

      if (Number(size) !== bytes.length) {
        throw new GogglesError('The font did not reach the goggles completely. Try again.')
      }
    }
  } finally {
    await sync.dispose()
  }
}

/**
 * The old font stays until the new one is on the goggles completely.
 * `old` is a pattern of other files to remove.
 */
export async function replaceFiles(adb: Adb, folder: string, files: FontFile[], old?: string) {
  await run(adb, [
    `mkdir -p ${folder}`,
    `rm -f ${files.map(({ path }) => `${folder}/${UPLOAD}${path}`).join(' ')}`,
  ])

  await upload(adb, folder, files)

  await run(adb, [
    ...(old ? [`rm -f ${folder}/${old}`] : []),
    ...files.map(({ path }) => `mv -f ${folder}/${UPLOAD}${path} ${folder}/${path}`),
    'sync',
  ])
}
