/**
 * Navigation wie in einer nativen App.
 *
 * Die Hauptseiten sind die Tabs der Tab-Leiste. Alles andere (Spiel, Team, Spieler,
 * Einstellungen …) sind Detailseiten, die auf den Stapel des Tabs gelegt werden, aus dem man
 * kommt. Jeder History-Eintrag merkt sich dazu im History-State den Tab, den History-Index der
 * Tab-Startseite und den Titel der vorherigen Seite. Daraus ergeben sich
 * - der aktive Tab (auch auf Detailseiten),
 * - Ziel und Beschriftung des Zurück-Buttons,
 * - „aktiven Tab erneut antippen“ → zurück zur Startseite des Tabs,
 * - die Richtung der Seitenübergänge (vor / zurück / Tab-Wechsel).
 */
import { useCallback } from 'react'
import { useLocation, useNavigate, type DataRouter, type Location, type NavigationType, type RouterNavigateOptions, type To } from 'react-router'
import { getPageTitle } from './pageTitle'
import { browserAnimatesHistoryNavigation, canAnimatePageTransitions } from './platform'

/* ------------------------------------------------------------------ */
/* Tabs und Detailseiten                                                */
/* ------------------------------------------------------------------ */

export const TAB_PATHS = ['/', '/standings', '/stats', '/teams', '/news'] as const
export type TabPath = (typeof TAB_PATHS)[number]

export const TAB_LABELS: Record<TabPath, string> = {
  '/': 'Spiele',
  '/standings': 'Tabelle',
  '/stats': 'Stats',
  '/teams': 'Teams',
  '/news': 'News',
}

export function isTabPath(pathname: string): pathname is TabPath {
  return (TAB_PATHS as readonly string[]).includes(pathname)
}

/** Tab einer Detailseite, die ohne Vorgeschichte geöffnet wurde (Link von außen, Neustart) */
function defaultTab(pathname: string): TabPath {
  if (pathname.startsWith('/teams/')) return '/teams'
  // Fantasy ist kein eigener Tab, sondern liegt unter Stats
  if (pathname === '/fantasy' || pathname.startsWith('/fantasy/')) return '/stats'
  if (pathname.startsWith('/players/')) return '/stats'
  return '/'
}

/* ------------------------------------------------------------------ */
/* Navigationszustand je History-Eintrag                                */
/* ------------------------------------------------------------------ */

interface NavEntry {
  /** Tab, auf dessen Stapel die Seite liegt */
  tab: TabPath
  /** History-Index der Tab-Startseite unter dieser Seite (falls bekannt) */
  rootIdx: number | null
  /** Titel der vorherigen Seite – Beschriftung des Zurück-Buttons */
  backTitle?: string
}

const STATE_KEY = 'nav'

/** Index des aktuellen History-Eintrags (React Router speichert ihn im History-State) */
export function historyIndex(): number {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx
  return typeof idx === 'number' ? idx : 0
}

export function navEntry(location: Pick<Location, 'pathname' | 'state'>): NavEntry {
  const raw = (location.state as Record<string, unknown> | null)?.[STATE_KEY] as Partial<NavEntry> | undefined
  const tab = isTabPath(location.pathname)
    ? location.pathname
    : raw?.tab && isTabPath(raw.tab)
      ? raw.tab
      : defaultTab(location.pathname)
  return {
    tab,
    rootIdx: typeof raw?.rootIdx === 'number' ? raw.rootIdx : null,
    backTitle: typeof raw?.backTitle === 'string' ? raw.backTitle : undefined,
  }
}

/** Eintrag für das Ziel einer Navigation, abgeleitet von der aktuellen Seite */
function nextNavEntry(from: Location, toPathname: string, replace: boolean): NavEntry {
  const current = navEntry(from)
  if (isTabPath(toPathname)) return { tab: toPathname, rootIdx: null }
  // Gleiche Seite, andere Parameter (z. B. Spielwoche): bleibt, wo sie ist
  if (toPathname === from.pathname || replace) return current
  const fromTab = isTabPath(from.pathname)
  return {
    tab: current.tab,
    rootIdx: fromTab ? historyIndex() : current.rootIdx,
    backTitle: fromTab ? TAB_LABELS[current.tab] : getPageTitle(),
  }
}

function withNavState(state: unknown, entry: NavEntry): unknown {
  // Fremden, nicht-objektförmigen State nicht anfassen
  if (state != null && (typeof state !== 'object' || Array.isArray(state))) return state
  return { ...(state as Record<string, unknown> | null), [STATE_KEY]: entry }
}

function targetPathname(to: To | null, from: Location): string {
  if (to == null) return from.pathname
  const path = typeof to === 'string' ? to : `${to.pathname ?? ''}${to.search ?? ''}`
  return new URL(path, `https://app${from.pathname}`).pathname
}

/* ------------------------------------------------------------------ */
/* Seitenübergänge                                                      */
/* ------------------------------------------------------------------ */

/**
 * push = Detailseite schiebt sich von rechts herein, pop = zurück, tab = Überblenden,
 * none = ohne Animation (z. B. wenn die Wischgeste die Seite schon weggeschoben hat).
 */
export type NavDirection = 'push' | 'pop' | 'tab' | 'none'

let forcedDirection: NavDirection | null = null

// Zurück/Vor, das der Browser selbst animiert (z. B. Wischgeste mit Vorschau): nicht doppelt
// animieren. Bewusst schon beim Laden des Moduls registriert – also vor dem Listener des Routers.
let browserAnimatedPop = false
if (typeof window !== 'undefined') {
  window.addEventListener(
    'popstate',
    (event) => {
      browserAnimatedPop = (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true
    },
    { capture: true },
  )
}

/** Die nächste Navigation mit einer bestimmten Animation ausführen. */
export function navigateWithDirection(direction: NavDirection, navigate: () => unknown) {
  forcedDirection = direction
  void navigate()
}

function directionBetween(
  from: { pathname: string; idx: number },
  to: { pathname: string; idx: number },
  action: NavigationType,
): NavDirection {
  if (from.pathname === to.pathname) return 'none'
  const fromTab = isTabPath(from.pathname)
  const toTab = isTabPath(to.pathname)
  if (action === 'POP') {
    if (browserAnimatesHistoryNavigation()) return 'none'
    if (fromTab && toTab) return 'tab'
    return to.idx < from.idx ? 'pop' : 'push'
  }
  return toTab ? 'tab' : 'push'
}

/**
 * Hängt die native Navigation an den Router:
 * - Jede Navigation auf eine andere Seite läuft als View Transition (React Router startet sie zum
 *   richtigen Zeitpunkt – auch bei Zurück/Vor, sofern der Hinweg animiert war).
 * - Die Richtung steht während des Übergangs als `data-nav` an <html> und steuert das CSS.
 * - Jeder neue History-Eintrag bekommt seinen Navigationszustand (Tab, Startseite, Titel davor).
 */
export function installNativeNavigation(router: DataRouter) {
  const navigate = router.navigate.bind(router) as (to: number | To | null, opts?: RouterNavigateOptions) => Promise<void>

  router.navigate = ((to: number | To | null, opts?: RouterNavigateOptions) => {
    if (typeof to === 'number') return navigate(to)
    const from = router.state.location
    const pathname = targetPathname(to, from)
    return navigate(to, {
      ...opts,
      viewTransition: opts?.viewTransition ?? (pathname !== from.pathname && canAnimatePageTransitions()),
      state: withNavState(opts?.state, nextNavEntry(from, pathname, opts?.replace === true)),
    })
  }) as DataRouter['navigate']

  let last = { key: router.state.location.key, pathname: router.state.location.pathname, idx: historyIndex() }
  router.subscribe((state, { viewTransitionOpts }) => {
    const location = state.location
    if (location.key === last.key) return
    const next = { key: location.key, pathname: location.pathname, idx: historyIndex() }
    const uaAnimated = state.historyAction === 'POP' && browserAnimatedPop
    const direction = forcedDirection ?? (uaAnimated ? 'none' : directionBetween(last, next, state.historyAction))
    forcedDirection = null
    browserAnimatedPop = false
    last = next
    if (viewTransitionOpts) document.documentElement.dataset.nav = canAnimatePageTransitions() ? direction : 'none'
  })
}

/* ------------------------------------------------------------------ */
/* Hooks                                                                */
/* ------------------------------------------------------------------ */

/** Tab, zu dem die aktuelle Seite gehört */
export function useActiveTab(): TabPath {
  return navEntry(useLocation()).tab
}

/** Ist die aktuelle Seite eine Detailseite (mit Zurück-Button)? */
export function useIsDetailPage(): boolean {
  return !isTabPath(useLocation().pathname)
}

/** Beschriftung des Zurück-Buttons: Titel der Seite davor, wenn er kurz genug ist */
export function useBackLabel(): string {
  const location = useLocation()
  const entry = navEntry(location)
  const title = historyIndex() > 0 && entry.backTitle ? entry.backTitle : TAB_LABELS[entry.tab]
  return title.length <= 8 ? title : 'Zurück'
}

/**
 * Zurück: in der History, sonst (Einstieg über Link von außen) zur Startseite des Tabs.
 * `animated: false`, wenn die Seite schon per Wischgeste hinausgeschoben wurde.
 */
export function useGoBack(): (options?: { animated?: boolean }) => void {
  const navigate = useNavigate()
  const location = useLocation()
  return useCallback(
    (options?: { animated?: boolean }) => {
      const animated = options?.animated ?? true
      if (historyIndex() > 0) {
        navigateWithDirection(animated ? 'pop' : 'none', () => navigate(-1))
        return
      }
      navigateWithDirection(animated ? 'pop' : 'none', () => navigate(navEntry(location).tab, { replace: true }))
    },
    [navigate, location],
  )
}

/**
 * Aktiven Tab erneut antippen: auf der Startseite nach oben scrollen, auf einer Detailseite
 * zurück zur Startseite des Tabs (wie in iOS-Apps).
 */
export function usePopToTabRoot(): (tab: TabPath) => boolean {
  const navigate = useNavigate()
  const location = useLocation()
  return useCallback(
    (tab: TabPath) => {
      const entry = navEntry(location)
      if (entry.tab !== tab) return false
      if (location.pathname === tab) {
        window.scrollTo({ top: 0, behavior: 'smooth' })
        return true
      }
      const idx = historyIndex()
      if (entry.rootIdx !== null && entry.rootIdx < idx) void navigate(entry.rootIdx - idx)
      else navigateWithDirection('pop', () => navigate(tab))
      return true
    },
    [navigate, location],
  )
}
