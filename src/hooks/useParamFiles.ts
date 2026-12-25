import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation } from 'wouter'

import { useRequestedRecent } from '@/hooks/useRequestedRecent'
import { isDialogOpen } from '@/hooks/useUndoKeys'
import { ParamsError, parseParams } from '@/lib/ardupilot/file'
import type { Params } from '@/lib/ardupilot/params'
import type { ParamFile, ParamRecent } from '@/lib/ardupilot/recent'
import { startHistory } from '@/lib/history'

const UNREADABLE = 'The browser could not read it.'

export const openSource = (
  name: string,
  source: string,
  options: Partial<Pick<ParamFile, 'isNew' | 'isDevice' | 'defaults'>> = {},
): ParamFile => ({
  name,
  source,
  isNew: false,
  ...options,
  history: startHistory<Params>(new Map()),
})

interface ParamFilesOptions {
  startPath: string
  recent: ParamRecent
  /** Throws when the parameters do not suit the tool. */
  check?: (params: Params) => void
}

/** The opened parameter file of a tool, its address and its place in the recent list. */
export function useParamFiles({ startPath, recent, check }: ParamFilesOptions) {
  const editorPath = `${startPath}/edit`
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

      navigate(editorPath, {
        replace: isReplaced,
        state: { isFromStart: !isReplaced || Boolean(window.history.state?.isFromStart) },
      })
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

        check?.(parseParams(source))
        show(openSource(file.name, source))
      } catch (cause) {
        setError(cause instanceof ParamsError ? cause.message : UNREADABLE)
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

  const goToStart = () => {
    setError(null)

    if (window.history.state?.isFromStart) {
      window.history.back()
    } else {
      navigate(`${startPath}?`, { replace: true })
    }
  }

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
    goToStart,
    goHome: () => navigate('/?'),
  }
}

export type ParamFiles = ReturnType<typeof useParamFiles>
