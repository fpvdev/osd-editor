import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'wouter'

import { useRequestedRecent } from '@/hooks/useRequestedRecent'
import { openSource, type ParamFile, type ParamRecent } from '@/lib/paramFiles'
import { isDialogOpen } from '@/lib/popups'
import { readingProblem, UNREADABLE } from '@/lib/values'

interface ParamFilesOptions {
  path: string
  recent: ParamRecent
  /** Throws when the file does not suit the tool. */
  check: (source: string) => void
}

/** The opened parameter file of a tool, its address and its place in the recent list. */
export function useParamFiles({ path, recent, check }: ParamFilesOptions) {
  const editorPath = `${path}/edit`
  const [location, navigate] = useLocation()
  const [opened, setOpened] = useState<(ParamFile & { id: number }) | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaveFailed, setIsSaveFailed] = useState(false)
  const nextId = useRef(0)
  const autosave = useRef(recent.createAutosave())

  const save = useCallback((file: ParamFile) => {
    // The forward button of the browser opens the editor again with the last changes.
    setOpened((shown) => shown && { ...shown, ...file })
    const current = autosave.current

    void current(file).then((isSaved) => {
      if (current === autosave.current) {
        setIsSaveFailed(!isSaved)
      }
    })
  }, [])

  const show = useCallback(
    (file: ParamFile, recentId?: string, isRequested = false) => {
      const id = nextId.current++

      autosave.current = recent.createAutosave(recentId ? { ...file, id: recentId } : undefined)
      const isReplaced = isRequested || window.location.hash === `#${editorPath}`

      // The editor address redirects to the start page while there is no file.
      flushSync(() => {
        setError(null)
        setIsSaveFailed(false)
        setOpened({ ...file, id })
      })

      navigate(editorPath, { replace: isReplaced })
    },
    [navigate, recent, editorPath],
  )

  const openFiles = useCallback(
    async ([file]: File[]) => {
      if (!file) {
        return
      }

      try {
        const source = await file.text()

        check(source)
        show(openSource(file.name, source))
      } catch (cause) {
        setError(readingProblem(cause))
      }
    },
    [show, check],
  )

  const openRecent = async (id: string, isRequested = false) => {
    const file = await recent.load(id).catch(() => null)

    if (file) {
      show(file, id, isRequested)
    } else {
      setError(UNREADABLE)
    }
  }

  useRequestedRecent((id) => void openRecent(id, true))

  useEffect(() => {
    const allowDrop = (event: DragEvent) => event.preventDefault()

    const drop = (event: DragEvent) => {
      event.preventDefault()

      if (!isDialogOpen()) {
        void openFiles([...(event.dataTransfer?.files ?? [])])
      }
    }

    window.addEventListener('dragover', allowDrop)
    window.addEventListener('drop', drop)

    return () => {
      window.removeEventListener('dragover', allowDrop)
      window.removeEventListener('drop', drop)
    }
  }, [openFiles])

  return {
    opened,
    isEditorAddress: location === editorPath,
    isSaveFailed,
    error,
    setError,
    show,
    save,
    rename: (name: string) => setOpened((shown) => shown && { ...shown, name }),
    openFiles,
    openRecent: (id: string) => openRecent(id),
  }
}

export type ParamFiles = ReturnType<typeof useParamFiles>
