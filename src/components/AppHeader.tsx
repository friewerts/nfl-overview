import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigation } from 'react-router'
import { useOnline } from '../hooks/useOnline'
import {
  TAB_LABELS,
  TAB_PATHS,
  useActiveTab,
  useBackLabel,
  useGoBack,
  useIsDetailPage,
  usePopToTabRoot,
} from '../lib/navigation'
import { ChevronLeftIcon, FootballIcon, OfflineIcon, SettingsIcon } from './icons'

interface CompactTitle {
  text?: string
  visible: boolean
}

const HIDDEN: CompactTitle = { visible: false }

/**
 * Kompakter Titel in der Leiste – wie bei iOS: Sobald der große Seitentitel (Element mit
 * `data-large-title` im Inhalt) unter die Leiste gescrollt ist, blendet er hier ein.
 * Der Titel darf später erscheinen (Daten laden) oder sich ändern (z. B. Spielwoche).
 */
function useCompactTitle(): CompactTitle {
  const { pathname } = useLocation()
  const [state, setState] = useState<CompactTitle & { pathname: string }>({ pathname, visible: false })

  useEffect(() => {
    const main = document.getElementById('main')
    if (!main) return
    let target: HTMLElement | null = null
    let intersection: IntersectionObserver | null = null
    let scrolledUnder = false

    const publish = () => {
      // `data-large-title` mit Wert = eigener Kurztitel; ohne Wert (React schreibt "true") = Textinhalt
      const label = target?.dataset.largeTitle
      const text = (label && label !== 'true' ? label : target?.textContent?.trim()) || undefined
      const visible = target !== null && scrolledUnder
      setState((prev) =>
        prev.pathname === pathname && prev.text === text && prev.visible === visible ? prev : { pathname, text, visible },
      )
    }

    const track = () => {
      const found = main.querySelector<HTMLElement>('[data-large-title]')
      if (found !== target) {
        intersection?.disconnect()
        intersection = null
        target = found
        scrolledUnder = false
        if (target) {
          const headerHeight = Math.round(document.querySelector('.app-header')?.getBoundingClientRect().height ?? 56)
          intersection = new IntersectionObserver(
            ([entry]) => {
              // Nur „darüber hinaus gescrollt“ zählt – nicht „noch unterhalb des Bildschirms“
              scrolledUnder = entry !== undefined && !entry.isIntersecting && entry.boundingClientRect.top < headerHeight
              publish()
            },
            { rootMargin: `-${headerHeight}px 0px 0px 0px` },
          )
          intersection.observe(target)
        }
      }
      publish()
    }

    const mutation = new MutationObserver(track)
    mutation.observe(main, { childList: true, subtree: true, characterData: true, attributeFilter: ['data-large-title'] })
    const frame = requestAnimationFrame(track)
    return () => {
      cancelAnimationFrame(frame)
      mutation.disconnect()
      intersection?.disconnect()
    }
  }, [pathname])

  return state.pathname === pathname ? state : HIDDEN
}

function BackButton() {
  const goBack = useGoBack()
  const label = useBackLabel()
  return (
    <button
      type="button"
      onClick={() => goBack()}
      aria-label={label === 'Zurück' ? 'Zurück' : `Zurück zu ${label}`}
      className="tap-dim -ml-2.5 flex h-10 shrink-0 items-center rounded-full pr-2.5 text-[15px] font-medium text-accent-ink md:hover:bg-surface-3"
    >
      <ChevronLeftIcon size={26} strokeWidth={2.2} />
      <span className="-ml-0.5 max-w-[4.75rem] truncate">{label}</span>
    </button>
  )
}

export function AppHeader() {
  const online = useOnline()
  const navigation = useNavigation()
  const detail = useIsDetailPage()
  const activeTab = useActiveTab()
  const popToRoot = usePopToTabRoot()
  const compact = useCompactTitle()
  const { pathname } = useLocation()

  return (
    // Bewusst deckend und ohne backdrop-blur: iOS (ab 26) blendet die Unschärfe am oberen Rand
    // nur aus, wenn dort ein deckendes fixed/sticky-Element sitzt.
    <header className="app-header safe-top sticky top-0 z-30 bg-bg">
      <div className="relative mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:gap-4">
        {detail && <BackButton />}

        <Link
          to="/"
          className={clsx(
            'tap-dim flex shrink-0 items-center gap-2.5 font-semibold tracking-tight transition-opacity duration-200',
            detail && 'max-md:hidden',
            compact.visible && 'max-md:pointer-events-none max-md:opacity-0',
          )}
          aria-label="NFL Overview – Startseite"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#2f86ea] to-[#1b4fa0] text-white shadow-sm">
            <FootballIcon size={19} />
          </span>
          <span className="text-[15px]">NFL Overview</span>
        </Link>

        {/* Kompakter Titel (mobil), mittig über der ganzen Leiste – je Seite neu, damit er beim
            Seitenwechsel nicht aus dem Zustand der vorherigen Seite heraus überblendet */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-14 items-center justify-center md:hidden">
          <span
            key={pathname}
            className={clsx(
              'max-w-[50%] truncate text-[16px] font-semibold tracking-tight transition duration-200 ease-out',
              compact.visible ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
            )}
          >
            {compact.text}
          </span>
        </div>

        <nav aria-label="Hauptnavigation" className="hidden flex-1 items-center gap-1 md:ml-4 md:flex">
          {TAB_PATHS.map((to) => {
            const active = to === activeTab
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => {
                  if (active && popToRoot(to)) event.preventDefault()
                }}
                className={clsx(
                  'rounded-full px-3 py-1.5 text-sm font-medium transition-colors',
                  active ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
                )}
              >
                {TAB_LABELS[to]}
              </Link>
            )
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          {!online && (
            <span className="animate-pop-in flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning" role="status">
              <OfflineIcon size={14} /> Offline
            </span>
          )}
          <NavLink
            to="/settings"
            aria-label="Einstellungen"
            title="Einstellungen"
            className={({ isActive }) =>
              clsx(
                'tap-dim inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors',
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
  )
}
