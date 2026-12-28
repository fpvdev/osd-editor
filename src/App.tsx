import { useEffect } from 'react'
import { Redirect, Route, Router, Switch } from 'wouter'

import { usePageRoute } from '@/hooks/usePageRoute'
import { watchDrops } from '@/lib/droppedFiles'
import { SECTIONS } from '@/lib/sections'
import { FontEditorPage } from '@/pages/font-editor/FontEditorPage'
import { OsdEditorPage } from '@/pages/osd-editor/OsdEditorPage'
import { OsdVideoPage } from '@/pages/osd-video/OsdVideoPage'
import { ParamEditorPage } from '@/pages/param-editor/ParamEditorPage'
import { StartPage } from '@/pages/start/StartPage'

export default function App() {
  useEffect(watchDrops, [])

  return (
    <Router hook={usePageRoute}>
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
          <StartPage />
        </Route>
        <Route path="/ardupilot/*?">
          <Redirect to={SECTIONS.osd.path} replace />
        </Route>
        <Route path="/video/*?">
          <Redirect to={SECTIONS.video.path} replace />
        </Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
    </Router>
  )
}
