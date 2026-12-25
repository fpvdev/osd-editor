import { useEffect, useMemo, useState } from 'react'

import { docsFor, type ParamDocsFile } from '@/lib/ardupilot/docs'
import docsUrl from '@/lib/ardupilot/docs.json?url'
import type { Params } from '@/lib/ardupilot/params'

let loading: Promise<ParamDocsFile> | undefined

const load = () =>
  (loading ??= fetch(docsUrl).then((response) => {
    if (!response.ok) {
      throw new Error(response.statusText)
    }

    return response.json()
  }))

/** Descriptions of the parameters, for the vehicle that has them. */
export function useParamDocs(params: Params) {
  const [file, setFile] = useState<ParamDocsFile | null>(null)
  const [isFailed, setIsFailed] = useState(false)

  useEffect(() => {
    let isCurrent = true

    load().then(
      (loaded) => isCurrent && setFile(loaded),
      () => {
        loading = undefined

        if (isCurrent) {
          setIsFailed(true)
        }
      },
    )

    return () => {
      isCurrent = false
    }
  }, [])

  const docs = useMemo(() => file && docsFor(file, params.keys()), [file, params])

  return { docs, isFailed }
}
