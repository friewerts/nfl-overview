import { useEffect, useRef } from 'react'
import { Outlet, ScrollRestoration } from 'react-router'
import { applyTheme, useResolvedTheme } from '../lib/settings'
import { AppHeader } from './AppHeader'
import { PullToRefresh, SwipeBack } from './Gestures'
import { TabBar } from './TabBar'
import { UpdatePrompt } from './UpdatePrompt'

export function Layout() {
  const theme = useResolvedTheme()
  const mainRef = useRef<HTMLElement>(null)

  useEffect(() => applyTheme(theme), [theme])

  return (
    // overflow-x-clip: Die beim Wischen verschobene Seite darf die Seite nicht verbreitern
    // (sonst ändert sich auf Mobilgeräten der Viewport und Übergänge brechen ab)
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Zum Inhalt springen
      </a>

      <AppHeader />

      {/* Liegt hinter der Seite und wird beim Wischen zurück sichtbar */}
      <SwipeBack targetRef={mainRef} />
      <PullToRefresh targetRef={mainRef} />

      <main ref={mainRef} id="main" className="app-main mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 sm:pt-6 md:pb-12">
        <Outlet />
      </main>

      <footer className="mx-auto hidden w-full max-w-6xl px-4 pb-8 text-xs text-ink-3 md:block">
        Daten: ESPN &amp; Sleeper (inoffizielle öffentliche APIs), Advanced Stats aus nflverse-Daten (CC BY 4.0), Charting: FTN Data via nflverse
        (CC BY-SA 4.0), Pressures: Pro Football Reference, Time to Throw: NFL Next Gen Stats. Kein offizielles Angebot der NFL.
      </footer>

      <TabBar />
      <UpdatePrompt />
      <ScrollRestoration />
    </div>
  )
}
