import { createBrowserRouter } from 'react-router'
import { Layout } from './components/Layout'
import { installNativeNavigation } from './lib/navigation'
import { RouteError } from './pages/RouteError'

/**
 * Routen werden pro Seite nachgeladen (Code-Splitting). Der Service Worker
 * precacht alle Chunks, offline funktioniert also trotzdem jede Seite.
 */
export const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    ErrorBoundary: RouteError,
    // Während die erste (lazy) Route lädt – ohne SSR genügt ein leerer Platzhalter
    HydrateFallback: () => null,
    children: [
      { index: true, lazy: () => import('./pages/ScoresPage').then((m) => ({ Component: m.default })) },
      { path: 'game/:id', lazy: () => import('./pages/GamePage').then((m) => ({ Component: m.default })) },
      { path: 'standings', lazy: () => import('./pages/StandingsPage').then((m) => ({ Component: m.default })) },
      { path: 'stats', lazy: () => import('./pages/StatsPage').then((m) => ({ Component: m.default })) },
      { path: 'fantasy', lazy: () => import('./pages/FantasyPage').then((m) => ({ Component: m.default })) },
      { path: 'fantasy/:playerId', lazy: () => import('./pages/FantasyPlayerPage').then((m) => ({ Component: m.default })) },
      { path: 'teams', lazy: () => import('./pages/TeamsPage').then((m) => ({ Component: m.default })) },
      { path: 'teams/:abbr', lazy: () => import('./pages/TeamPage').then((m) => ({ Component: m.default })) },
      { path: 'players/:id', lazy: () => import('./pages/PlayerPage').then((m) => ({ Component: m.default })) },
      { path: 'news', lazy: () => import('./pages/NewsPage').then((m) => ({ Component: m.default })) },
      { path: 'settings', lazy: () => import('./pages/SettingsPage').then((m) => ({ Component: m.default })) },
      { path: '*', lazy: () => import('./pages/NotFoundPage').then((m) => ({ Component: m.default })) },
    ],
  },
])

// Seitenübergänge, Tab-Stapel und Zurück-Logik wie in einer nativen App
installNativeNavigation(router)
