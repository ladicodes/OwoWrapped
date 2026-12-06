import { AnimatePresence, motion } from 'motion/react'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { setAnalyticsSuspended } from './analytics'
import { audio } from './audio/engine'
import { ConsentBanner } from './components/ConsentBanner'
import { Home } from './components/Home'
import { Analyzing } from './components/Analyzing'
import { buildDemo } from './lib/demo'
import { proposeTransferMatches } from './lib/analyze'
import { buildWrapped, type Wrapped } from './lib/wrapped'
import { terminateWorkers } from './lib/parsers/importFile'

const ImportFlow = lazy(() => import('./components/ImportFlow'))
const Story = lazy(() => import('./components/Story'))
const InfoPage = lazy(() => import('./components/InfoPages'))

export type View = 'home' | 'import' | 'analyzing' | 'story' | 'privacy' | 'methodology'

function viewFromPath(): View {
  const p = window.location.pathname
  if (p === '/privacy') return 'privacy'
  if (p === '/methodology') return 'methodology'
  return 'home'
}

export function App() {
  const [view, setView] = useState<View>(viewFromPath)
  // Financial results live only in this React state: never in storage, URLs or analytics.
  const [wrapped, setWrapped] = useState<Wrapped | null>(null)
  const [pending, setPending] = useState<Wrapped | null>(null)
  // Where the story was, so returning from an info page resumes instead of restarting.
  const [resumeAt, setResumeAt] = useState<number | null>(null)

  const go = useCallback((v: View) => {
    const path = v === 'privacy' ? '/privacy' : v === 'methodology' ? '/methodology' : '/'
    if (window.location.pathname !== path) window.history.pushState(null, '', path)
    setView(v)
    window.scrollTo({ top: 0 })
  }, [])

  useEffect(() => {
    const onPop = () => setView((cur) => {
      const next = viewFromPath()
      // Back from an info page returns to wherever the user was.
      if (next === 'home' && (cur === 'privacy' || cur === 'methodology') && wrapped) return 'story'
      return next
    })
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [wrapped])

  useEffect(() => {
    setAnalyticsSuspended(view === 'import' || view === 'analyzing' || view === 'story' || wrapped !== null)
  }, [view, wrapped])

  const reset = useCallback(() => {
    setWrapped(null)
    setPending(null)
    setResumeAt(null)
    terminateWorkers()
    void audio.dispose()
    go('home')
  }, [go])

  const startDemo = useCallback(() => {
    const statements = buildDemo()
    setPending(buildWrapped(statements, proposeTransferMatches(statements), true))
    go('analyzing')
  }, [go])

  return (
    <>
      <Suspense fallback={<div className="grid min-h-dvh place-items-center text-lime">Loading…</div>}>
        <AnimatePresence mode="wait">
          <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            {view === 'home' && <Home onStart={() => go('import')} onDemo={startDemo} onNavigate={go} hasResults={!!wrapped} onResume={() => setView('story')} />}
            {view === 'import' && (
              <ImportFlow
                onCancel={reset}
                onNavigate={go}
                onReady={(w) => {
                  setPending(w)
                  go('analyzing')
                }}
              />
            )}
            {view === 'analyzing' && pending && (
              <Analyzing
                isDemo={pending.isDemo}
                onDone={() => {
                  setResumeAt(null)
                  setWrapped(pending)
                  setPending(null)
                  setView('story')
                }}
              />
            )}
            {view === 'story' && wrapped && <Story data={wrapped} onReset={reset} onNavigate={go} resumeAt={resumeAt} onPosition={setResumeAt} />}
            {(view === 'privacy' || view === 'methodology') && <InfoPage page={view} onBack={() => (wrapped ? setView('story') : go('home'))} onNavigate={go} />}
          </motion.div>
        </AnimatePresence>
      </Suspense>
      {view === 'home' && <ConsentBanner onPrivacy={() => go('privacy')} />}
    </>
  )
}
