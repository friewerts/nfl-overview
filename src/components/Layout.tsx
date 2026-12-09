import clsx from 'clsx'
import { useEffect, type ComponentType } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useNavigation } from 'react-router'
import { applyTheme, useResolvedTheme } from '../lib/settings'
import { useOnline } from '../hooks/useOnline'
import { UpdatePrompt } from './UpdatePrompt'
import {
  CalendarIcon,
  FootballIcon,
  NewsIcon,
  OfflineIcon,
  SettingsIcon,
  ShieldIcon,
  SparklesIcon,
  StandingsIcon,
  StatsIcon,
} from './icons'

interface NavItem {
  to: string
  label: string
  icon: ComponentType<{ size?: number }>
  end?: boolean
}

const NAV: NavItem[] = [
  { to: '/', label: 'Spiele', icon: CalendarIcon, end: true },
  { to: '/standings', label: 'Tabelle', icon: StandingsIcon },
  { to: '/stats', label: 'Stats', icon: StatsIcon },
  { to: '/fantasy', label: 'Fantasy', icon: SparklesIcon },
  { to: '/teams', label: 'Teams', icon: ShieldIcon },
  { to: '/news', label: 'News', icon: NewsIcon },
]

export function Layout() {
  const theme = useResolvedTheme()
  const online = useOnline()
  const navigation = useNavigation()

  useEffect(() => applyTheme(theme), [theme])

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Zum Inhalt springen
      </a>

      {/* Bewusst deckend und ohne backdrop-blur: iOS (ab 26) blendet die Unschärfe am oberen Rand
          nur aus, wenn dort ein deckendes fixed/sticky-Element sitzt. */}
      <header className="safe-top sticky top-0 z-30 border-b border-line bg-bg">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link to="/" className="flex items-center gap-2.5 font-semibold tracking-tight" aria-label="NFL Overview – Startseite">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2f86ea] to-[#1b4fa0] text-white shadow-sm">
              <FootballIcon size={19} />
            </span>
            <span className="text-[15px]">NFL Overview</span>
          </Link>

          <nav aria-label="Hauptnavigation" className="ml-4 hidden flex-1 items-center gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  clsx(
                    'rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                    isActive ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            {!online && (
              <span className="flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning" role="status">
                <OfflineIcon size={14} /> Offline
              </span>
            )}
            <NavLink
              to="/settings"
              aria-label="Einstellungen"
              title="Einstellungen"
              className={({ isActive }) =>
                clsx(
                  'inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors',
                  isActive ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
                )
              }
            >
              <SettingsIcon />
            </NavLink>
          </div>
        </div>
        {/* Ladeindikator für Seitenwechsel */}
        <div
          className={clsx(
            'absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent transition-transform duration-500',
            navigation.state === 'loading' ? 'scale-x-75' : 'scale-x-0',
          )}
          aria-hidden="true"
        />
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-4 pb-28 sm:pt-6 md:pb-12">
        <Outlet />
      </main>

      <footer className="mx-auto hidden w-full max-w-6xl px-4 pb-8 text-xs text-ink-3 md:block">
        Daten: ESPN &amp; Sleeper (inoffizielle öffentliche APIs). Kein offizielles Angebot der NFL.
      </footer>

      {/* Tab-Leiste (mobil) */}
      <nav
        aria-label="Hauptnavigation"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line backdrop-blur-xl md:hidden"
        style={{ background: 'var(--header-bg)' }}
      >
        <div className="mx-auto grid max-w-lg grid-cols-6">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  'flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10.5px] font-medium transition-colors',
                  isActive ? 'text-accent-ink' : 'text-ink-3',
                )
              }
            >
              <item.icon size={22} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <UpdatePrompt />
      <ScrollRestoration />
    </div>
  )
}
