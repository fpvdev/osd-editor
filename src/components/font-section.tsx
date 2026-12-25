import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CircleAlertIcon, ExternalLinkIcon } from 'lucide-react'
import { Redirect, useLocation } from 'wouter'
import { AppHeader } from '@/components/app-header'
import { FontChoiceDialog } from '@/components/font-choice-dialog'
import { FontEditor } from '@/components/font-editor'
import { GitHubIcon } from '@/components/github-icon'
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
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useFontChoice } from '@/hooks/use-font-choice'
import { isDialogOpen } from '@/hooks/use-font-history'
import { loadFiles, loadUrl, type LoadedFont } from '@/lib/font/load'
import { loadRecent, saveRecent } from '@/lib/font/recent'
import { FontError } from '@/lib/font/types'
import { SECTIONS } from '@/lib/sections'

const REPOSITORY = 'https://github.com/fpvdev/osd-editor'
const { label, path: START_PATH } = SECTIONS.font
const EDITOR_PATH = `${START_PATH}/edit`
const URL_PARAM = 'url'

const editorAddress = (url: string | null) =>
  `${EDITOR_PATH}?${new URLSearchParams(url ? { [URL_PARAM]: url } : {})}`

interface OpenedFont {
  id: number
  font: LoadedFont
  url: string | null
  recentId: string | null
}

export function FontSection() {
  const [location, navigate] = useLocation()
  const [sharedUrl] = useState(
    () => new URLSearchParams(window.location.search).get(URL_PARAM) || null,
  )
  const [opened, setOpened] = useState<OpenedFont | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(sharedUrl !== null)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [leave, setLeave] = useState<{ proceed: () => void } | null>(null)
  const nextId = useRef(0)
  const request = useRef<AbortController>(null)
  const { choose, fonts, answer } = useFontChoice()

  const remember = useCallback(async (id: number, font: LoadedFont, replacedId?: string | null) => {
    const recentId = await saveRecent(font, replacedId)
    if (recentId) setOpened((current) => (current?.id === id ? { ...current, recentId } : current))
  }, [])

  const show = useCallback(
    (font: LoadedFont, url: string | null, { replace = false } = {}) => {
      const id = nextId.current++
      // The editor address redirects to the start page while there is no font.
      flushSync(() => {
        setHasUnsavedChanges(false)
        setOpened({ id, font, url, recentId: null })
      })
      navigate(editorAddress(url), {
        replace,
        state: replace ? window.history.state : { isFromStart: true },
      })
      void remember(id, font)
    },
    [navigate, remember],
  )

  const goToStart = useCallback(() => {
    setError(null)
    setHasUnsavedChanges(false)
    if (window.history.state?.isFromStart) {
      window.history.back()
    } else {
      navigate(`${START_PATH}?`, { replace: true })
      setOpened(null)
    }
  }, [navigate])

  const confirmLeave = useCallback(
    (proceed: () => void) => {
      if (hasUnsavedChanges) setLeave({ proceed })
      else proceed()
    },
    [hasUnsavedChanges],
  )

  const load = useCallback(
    async (
      source: (signal: AbortSignal) => Promise<LoadedFont | null>,
      url: string | null,
      isShared = false,
    ) => {
      request.current?.abort()
      const controller = new AbortController()
      request.current = controller
      setLoading(true)
      setError(null)
      try {
        const font = await source(controller.signal)
        if (controller.signal.aborted) return
        if (!font) return setLoading(false)
        const isEditorOpen = window.location.hash === `#${EDITOR_PATH}`
        show(font, url, { replace: isShared || isEditorOpen })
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
      if (files.length > 0) load(() => loadFiles(files, choose), null)
    },
    [load, choose],
  )
  const openUrl = useCallback(
    (url: string, isShared = false) =>
      load((signal) => loadUrl(url, choose, signal), url.trim(), isShared),
    [load, choose],
  )

  const openRecent = useCallback((id: string) => load(() => loadRecent(id), null), [load])

  useEffect(() => {
    if (sharedUrl !== null) openUrl(sharedUrl, true)
    return () => request.current?.abort()
  }, [openUrl, sharedUrl])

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

  const isEditorAddress = location === EDITOR_PATH
  useEffect(() => {
    if (!opened || !hasUnsavedChanges || isEditorAddress) return
    navigate(editorAddress(opened.url), { state: { isFromStart: true } })
    setLeave({ proceed: goToStart })
  }, [opened, hasUnsavedChanges, isEditorAddress, navigate, goToStart])

  const notice = error && (
    <Alert variant="destructive" className="mx-auto mb-6 max-w-xl">
      <CircleAlertIcon />
      <AlertTitle>Could not open the font</AlertTitle>
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  )

  return (
    <div className="min-h-svh">
      {opened && (isEditorAddress || hasUnsavedChanges) ? (
        <FontEditor
          key={opened.id}
          {...opened.font}
          isStored={opened.recentId !== null}
          onExport={(font) => remember(opened.id, font, opened.recentId)}
          onHome={() => confirmLeave(goToStart)}
          onUnsavedChange={setHasUnsavedChanges}
        >
          {notice}
        </FontEditor>
      ) : (
        <>
          {isEditorAddress && <Redirect to={loading ? START_PATH : `${START_PATH}?`} replace />}
          <AppHeader section={label}>
            {loading && <Spinner aria-label="Loading font" />}
            <Button
              variant="ghost"
              className="-mr-2 px-2 font-normal text-muted-foreground"
              asChild
            >
              <a
                href={REPOSITORY}
                target="_blank"
                rel="noreferrer"
                aria-label="Source code on GitHub"
                title="Source code on GitHub"
              >
                <GitHubIcon />
                <span className="max-sm:hidden">GitHub</span>
                <ExternalLinkIcon className="size-3.5 max-sm:hidden" />
              </a>
            </Button>
          </AppHeader>
          <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
            {notice}
            <OpenFont
              disabled={loading}
              onFiles={openFiles}
              onUrl={openUrl}
              onRecent={openRecent}
              onCreate={(font) => show(font, null)}
            />
          </main>
        </>
      )}

      <FontChoiceDialog fonts={fonts} onAnswer={answer} />

      <AlertDialog open={leave !== null} onOpenChange={(open) => !open && setLeave(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything you have not exported will be lost.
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
