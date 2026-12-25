import { Redirect, Route, Router, Switch } from 'wouter'
import { ArdupilotSection } from '@/components/ardupilot-section'
import { FontSection } from '@/components/font-section'
import { ParamsSection } from '@/components/params-section'
import { StartPage } from '@/components/start-page'
import { useHashRoute } from '@/hooks/use-hash-route'
import { SECTIONS } from '@/lib/sections'

/** Links to a font may have no address of the section. */
const hasSharedFont = () => new URLSearchParams(window.location.search).has('url')

export default function App() {
  return (
    <Router hook={useHashRoute}>
      <Switch>
        <Route path={`${SECTIONS.font.path}/*?`}>
          <FontSection />
        </Route>
        <Route path={`${SECTIONS.ardupilot.path}/*?`}>
          <ArdupilotSection />
        </Route>
        <Route path={`${SECTIONS.params.path}/*?`}>
          <ParamsSection />
        </Route>
        <Route path="/">
          {() => (hasSharedFont() ? <Redirect to={SECTIONS.font.path} replace /> : <StartPage />)}
        </Route>
        <Route>
          <Redirect to="/" replace />
        </Route>
      </Switch>
    </Router>
  )
}
