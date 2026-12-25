import { Redirect, Route, Router, Switch } from 'wouter'
import { FontSection } from '@/components/font-section'
import { useHashRoute } from '@/hooks/use-hash-route'
import { SECTIONS } from '@/lib/sections'

export default function App() {
  return (
    <Router hook={useHashRoute}>
      <Switch>
        <Route path={`${SECTIONS.font.path}/*?`}>
          <FontSection />
        </Route>
        <Route>
          <Redirect to={SECTIONS.font.path} replace />
        </Route>
      </Switch>
    </Router>
  )
}
