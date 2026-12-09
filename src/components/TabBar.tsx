import clsx from 'clsx'
import { useState, type ComponentType } from 'react'
import { Link } from 'react-router'
import { TAB_LABELS, TAB_PATHS, useActiveTab, usePopToTabRoot, type TabPath } from '../lib/navigation'
import { CalendarIcon, NewsIcon, ShieldIcon, SparklesIcon, StandingsIcon, StatsIcon } from './icons'

const ICONS: Record<TabPath, ComponentType<{ size?: number }>> = {
  '/': CalendarIcon,
  '/standings': StandingsIcon,
  '/stats': StatsIcon,
  '/fantasy': SparklesIcon,
  '/teams': ShieldIcon,
  '/news': NewsIcon,
}

/** Tab-Leiste (mobil) mit gleitendem Indikator; aktiven Tab antippen → nach oben bzw. zur Startseite */
export function TabBar() {
  const activeTab = useActiveTab()
  const popToRoot = usePopToTabRoot()
  const index = TAB_PATHS.indexOf(activeTab)

  // Kleiner „Pop“ des Icons, wenn ein Tab aktiv wird – nicht schon beim Start der App
  const [previous, setPrevious] = useState(activeTab)
  const [popped, setPopped] = useState<TabPath | null>(null)
  if (previous !== activeTab) {
    setPrevious(activeTab)
    setPopped(activeTab)
  }

  return (
    <nav
      aria-label="Hauptnavigation"
      className="app-tabbar safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line backdrop-blur-xl md:hidden"
      style={{ background: 'var(--header-bg)' }}
    >
      <div className="relative mx-auto grid max-w-lg grid-cols-6">
        <span
          aria-hidden="true"
          className="tabbar-indicator pointer-events-none absolute top-1.5 left-0 flex h-8 w-1/6 justify-center"
          style={{ transform: `translateX(${index * 100}%)` }}
        >
          <span className="h-full w-14 rounded-full bg-accent-soft" />
        </span>
        {TAB_PATHS.map((to) => {
          const active = to === activeTab
          const Icon = ICONS[to]
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => {
                if (active && popToRoot(to)) event.preventDefault()
              }}
              className={clsx(
                'tab-item relative flex flex-col items-center gap-1 pt-2 pb-1.5 text-[10.5px] font-medium transition-colors duration-200',
                active ? 'text-accent-ink' : 'text-ink-3',
              )}
            >
              <span className={clsx('tab-icon flex h-7 items-center', popped === to && 'tab-icon-pop')}>
                <Icon size={22} />
              </span>
              {TAB_LABELS[to]}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
