/** Large files take the browser some time to copy. */
const KEPT_MS = 60_000

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = fileName
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), KEPT_MS)
}

export const download = (bytes: Uint8Array, fileName: string, type: string) =>
  downloadBlob(new Blob([new Uint8Array(bytes)], { type }), fileName)
