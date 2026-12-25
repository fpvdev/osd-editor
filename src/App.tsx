import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlertIcon } from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { FontEditor } from '@/components/font-editor'
import { OpenFont } from '@/components/open-font'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Spinner } from '@/components/ui/spinner'
import { isDialogOpen } from '@/hooks/use-font-history'
import { loadFiles, loadUrl, type LoadedFont } from '@/lib/font/load'
import { FontError } from '@/lib/font/types'

const URL_PARAM = 'url'

function setSharedUrl(url: string | null) {
  const next = new URL(window.location.href)
  if (url) next.searchParams.set(URL_PARAM, url)
  else next.searchParams.delete(URL_PARAM)
  window.history.replaceState(null, '', next)
}

export default function App() {
  const [loaded, setLoaded] = useState<LoadedFont | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadId, setLoadId] = useState(0)
  const [leave, setLeave] = useState<{ proceed: () => void } | null>(null)
  const hasUnsavedChanges = useRef(false)
  const request = useRef<AbortController>(null)

  const show = useCallback((font: LoadedFont | null, url: string | null) => {
    hasUnsavedChanges.current = false
    setLoaded(font)
    setLoadId((id) => id + 1)
    setSharedUrl(url)
  }, [])

  const confirmLeave = useCallback((proceed: () => void) => {
    if (hasUnsavedChanges.current) setLeave({ proceed })
    else proceed()
  }, [])

  const load = useCallback(
    async (source: (signal: AbortSignal) => Promise<LoadedFont>, url: string | null) => {
      request.current?.abort()
      const controller = new AbortController()
      request.current = controller
      setLoading(true)
      setError(null)
      try {
        const font = await source(controller.signal)
        if (controller.signal.aborted) return
        show(font, url)
      } catch (cause) {
        if (controller.signal.aborted) return
        setError(cause instanceof FontError ? cause.message : 'The file is damaged or not a font.')
      }
      setLoading(false)
    },
    [show],
  )

  const openFiles = useCallback(
    (files: File[]) => {
      if (files.length > 0) load(() => loadFiles(files), null)
    },
    [load],
  )
  const openUrl = useCallback(
    (url: string) => load((signal) => loadUrl(url, signal), url.trim()),
    [load],
  )

  useEffect(() => {
    const url = new URLSearchParams(window.location.search).get(URL_PARAM)
    if (url) openUrl(url)
    return () => request.current?.abort()
  }, [openUrl])

  useEffect(() => {
    const allowDrop = (event: DragEvent) => event.preventDefault()
    const drop = (event: DragEvent) => {
      event.preventDefault()
      const files = [...(event.dataTransfer?.files ?? [])]
      if (files.length > 0 && !isDialogOpen()) confirmLeave(() => openFiles(files))
    }
    window.addEventListener('dragover', allowDrop)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', allowDrop)
      window.removeEventListener('drop', drop)
    }
  }, [openFiles, confirmLeave])

  const close = () => {
    setError(null)
    show(null, null)
  }

  const reportUnsaved = useCallback((value: boolean) => {
    hasUnsavedChanges.current = value
  }, [])

  const notice = error && (
    <Alert variant="destructive" className="mx-auto mb-6 max-w-xl">
      <CircleAlertIcon />
      <AlertTitle>Could not open the font</AlertTitle>
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  )

  return (
    <div className="min-h-svh">
      {loaded ? (
        <FontEditor
          key={loadId}
          {...loaded}
          onOpenAnother={() => confirmLeave(close)}
          onUnsavedChange={reportUnsaved}
        >
          {notice}
        </FontEditor>
      ) : (
        <>
          <AppHeader>{loading && <Spinner aria-label="Loading font" />}</AppHeader>
          <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
            {notice}
            <OpenFont
              disabled={loading}
              onFiles={openFiles}
              onUrl={openUrl}
              onCreate={(font) => show(font, null)}
            />
          </main>
        </>
      )}

      <AlertDialog open={leave !== null} onOpenChange={(open) => !open && setLeave(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Changes that you have not exported will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => leave?.proceed()}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
