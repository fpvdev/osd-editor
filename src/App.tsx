import { useEffect } from 'react'
import { Redirect, Route, Router, Switch } from 'wouter'

import { useHashRoute } from '@/hooks/useHashRoute'
import { watchDrops } from '@/lib/droppedFiles'
import { SECTIONS } from '@/lib/sections'
import { FontEditorPage } from '@/pages/font-editor/FontEditorPage'
import { OsdEditorPage } from '@/pages/osd-editor/OsdEditorPage'
import { OsdVideoPage } from '@/pages/osd-video/OsdVideoPage'
import { ParamEditorPage } from '@/pages/param-editor/ParamEditorPage'
import { StartPage } from '@/pages/start/StartPage'

/** Links to a font may have no address of the section. */
const hasSharedFont = () => new URLSearchParams(window.location.search).has('url')

export default function App() {
  useEffect(watchDrops, [])

  return (
    <Router hook={useHashRoute}>
      <Switch>
        <Route path={`${SECTIONS.font.path}/*?`}>
          <FontEditorPage />
        </Route>
        <Route path={`${SECTIONS.osd.path}/*?`}>
          <OsdEditorPage />
        </Route>
        <Route path={`${SECTIONS.video.path}/*?`}>
          <OsdVideoPage />
        </Route>
        <Route path={`${SECTIONS.params.path}/*?`}>
          <ParamEditorPage />
        </Route>
        <Route path="/">
          {() => (hasSharedFont() ? <Redirect to={SECTIONS.font.path} replace /> : <StartPage />)}
        </Route>
        <Route path="/ardupilot/*?">
          <Redirect to={SECTIONS.osd.path} replace />
        </Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
    </Router>
  )
}
