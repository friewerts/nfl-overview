import clsx from 'clsx'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Direction } from '../lib/ranking'
import { RefreshIcon } from './icons'

/**
 * Gleitender Indikator (Thumb/Unterstrich) unter dem aktiven Element einer Leiste.
 * Positioniert direkt am DOM – das aktive Element trägt `data-active="true"`.
 */
function useSlidingIndicator(activeKey: string, inset = 0) {
  const containerRef = useRef<HTMLDivElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  const firstRun = useRef(true)

  useLayoutEffect(() => {
    const container = containerRef.current
    const indicator = indicatorRef.current
    if (!container || !indicator) return
    const place = () => {
      const active = container.querySelector<HTMLElement>('[data-active="true"]')
      if (!active) {
        indicator.style.opacity = '0'
        return
      }
      indicator.style.opacity = '1'
      indicator.style.width = `${active.offsetWidth - inset * 2}px`
      indicator.style.transform = `translateX(${active.offsetLeft + inset}px)`
    }
    place()
    // Aktives Element in einer scrollbaren Leiste ins Bild holen (nur waagerecht)
    const active = container.querySelector<HTMLElement>('[data-active="true"]')
    if (active && container.scrollWidth > container.clientWidth) {
      const left = active.offsetLeft - (container.clientWidth - active.offsetWidth) / 2
      container.scrollTo({ left, behavior: firstRun.current ? 'instant' : 'smooth' })
    }
    // Erst nach der ersten Positionierung animieren
    const frame = requestAnimationFrame(() => indicator.setAttribute('data-ready', ''))
    firstRun.current = false
    const observer = new ResizeObserver(place)
    for (const child of Array.from(container.children)) observer.observe(child)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [activeKey, inset])

  return { containerRef, indicatorRef }
}

/* ------------------------------------------------------------------ */
/* Layout                                                               */
/* ------------------------------------------------------------------ */

export function PageHeader({
  title,
  subtitle,
  actions,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="mb-4 sm:mb-6">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 data-large-title className="truncate text-2xl font-bold tracking-tight sm:text-3xl">
            {title}
          </h1>
          {subtitle && <p className="mt-0.5 truncate text-sm text-ink-2">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </header>
  )
}

export function SectionTitle({ children, aside, className }: { children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={clsx('mb-2 flex items-baseline justify-between gap-3 px-1', className)}>
      <h2 className="text-sm font-semibold tracking-wide text-ink-2 uppercase">{children}</h2>
      {aside && <div className="text-xs text-ink-3">{aside}</div>}
    </div>
  )
}

/**
 * Horizontal scrollbarer Bereich für breite Tabellen. Setzt data-scrolled,
 * sobald nach rechts gescrollt wurde – das blendet an Zellen mit .sticky-edge
 * eine Kante ein.
 */
export function ScrollX({ children, className }: { children: ReactNode; className?: string }) {
  const [scrolled, setScrolled] = useState(false)
  return (
    <div
      className={clsx('overflow-x-auto', className)}
      data-scrolled={scrolled || undefined}
      onScroll={(e) => setScrolled(e.currentTarget.scrollLeft > 0)}
    >
      {children}
    </div>
  )
}

export function Card({ children, className, as: As = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' }) {
  return <As className={clsx('card', className)}>{children}</As>
}

/* ------------------------------------------------------------------ */
/* Steuerelemente                                                       */
/* ------------------------------------------------------------------ */

export interface SegmentOption<T extends string> {
  value: T
  label: ReactNode
  hint?: string
}

/**
 * Umschalter wie das iOS-Segmented-Control.
 *
 * Kein Segment wird je schmaler als seine Beschriftung – in drei Stufen:
 * 1. Passt es, sind alle Segmente gleich breit (so breit wie das längste Label).
 * 2. Wird es eng, bekommt jedes Segment mindestens die Breite seines Labels, der Rest wird
 *    gleichmäßig verteilt.
 * 3. Reicht selbst das nicht (sehr schmale Displays), lässt sich die Leiste waagerecht wischen.
 *
 * Deshalb ein Grid mit `minmax(min-content, 1fr)`-Spalten und nicht Flex mit `flex-1`: Bei
 * Basis 0 teilt der Browser die Breite stur gleichmäßig auf, längere Labels („Advanced“
 * neben „Basis“, „Regular Season“ neben „Playoffs“) liefen dann über Segment und Thumb.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
  className,
}: {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  size?: 'sm' | 'md'
  className?: string
}) {
  // Neu messen, wenn sich die Auswahl oder die Segmente selbst ändern
  const { containerRef, indicatorRef } = useSlidingIndicator(`${value}|${options.map((o) => o.value).join('|')}`)
  return (
    <div
      ref={containerRef}
      role="radiogroup"
      aria-label={label}
      className={clsx(
        'scrollbar-none relative inline-grid max-w-full auto-cols-[minmax(min-content,1fr)] grid-flow-col overflow-x-auto overscroll-x-contain rounded-xl bg-surface-3/70 p-1',
        className,
      )}
    >
      {/* Gleitender „Thumb“ wie beim iOS-Segmented-Control */}
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="slide-indicator pointer-events-none absolute inset-y-1 left-0 rounded-lg bg-segment-active opacity-0 shadow-sm ring-1 ring-line"
      />
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            data-active={active}
            title={o.hint}
            onClick={() => onChange(o.value)}
            className={clsx(
              // Fokusrahmen nach innen – die Leiste kann scrollen und würde ihn sonst beschneiden
              'segment relative rounded-lg font-medium whitespace-nowrap transition-colors duration-200 focus-visible:-outline-offset-2',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
              active ? 'text-ink' : 'text-ink-2 hover:text-ink',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
  label: string
}) {
  const id = useId()
  const { containerRef, indicatorRef } = useSlidingIndicator(value, 8)
  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={label}
      className="scrollbar-none relative -mx-4 flex gap-1 overflow-x-auto overscroll-x-contain border-b border-line px-4"
    >
      {tabs.map((t) => {
        const active = t.value === value
        return (
          <button
            key={t.value}
            id={`${id}-${t.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active}
            onClick={() => onChange(t.value)}
            className={clsx(
              'relative shrink-0 px-3 py-2.5 text-sm font-medium transition-colors duration-200',
              active ? 'text-ink' : 'text-ink-2 hover:text-ink',
            )}
          >
            {t.label}
          </button>
        )
      })}
      {/* Gleitender Unterstrich */}
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="slide-indicator pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-accent opacity-0"
      />
    </div>
  )
}

/** Inhalt eines Tabs – blendet beim Wechsel sanft ein (nicht schon beim Öffnen der Seite) */
export function TabPanel({ tabKey, children }: { tabKey: string; children: ReactNode }) {
  const [initialKey] = useState(tabKey)
  const [switched, setSwitched] = useState(false)
  if (!switched && tabKey !== initialKey) setSwitched(true)
  return (
    <div key={tabKey} role="tabpanel" className={switched ? 'animate-content-in' : undefined}>
      {children}
    </div>
  )
}

export function IconButton({
  label,
  onClick,
  children,
  active,
  className,
  disabled,
}: {
  label: string
  onClick?: () => void
  children: ReactNode
  active?: boolean
  className?: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={clsx(
        'inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-40',
        active ? 'bg-accent-soft text-accent-ink' : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
        className,
      )}
    >
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Zustände                                                             */
/* ------------------------------------------------------------------ */

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton', className)} aria-hidden="true" />
}

export function SkeletonList({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={clsx('space-y-3', className)} aria-busy="true" aria-label="Lädt …">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-20 w-full rounded-2xl" />
      ))}
    </div>
  )
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  const message = offline
    ? 'Du bist offline und für diese Ansicht liegen noch keine gespeicherten Daten vor.'
    : 'Die Daten konnten gerade nicht geladen werden.'
  return (
    <div role="alert" className={clsx('card flex flex-col items-center text-center', compact ? 'p-4' : 'p-8')}>
      <p className="font-medium">{offline ? 'Offline' : 'Fehler beim Laden'}</p>
      <p className="mt-1 max-w-sm text-sm text-ink-2">{message}</p>
      {error instanceof Error && !offline && <p className="mt-1 text-xs text-ink-3">{error.message}</p>}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="tap mt-4 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <RefreshIcon size={16} /> Erneut versuchen
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center p-8 text-center">
      {icon && <div className="mb-3 text-ink-3">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-ink-2">{children}</div>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Badges                                                               */
/* ------------------------------------------------------------------ */

export function LiveBadge({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-critical uppercase', className)}>
      <span className="live-dot h-1.5 w-1.5 rounded-full bg-critical" aria-hidden="true" />
      Live
    </span>
  )
}

const INJURY_STYLES: Record<string, { label: string; className: string; title: string }> = {
  questionable: { label: 'Q', className: 'bg-warning-soft text-warning', title: 'Questionable (fraglich)' },
  doubtful: { label: 'D', className: 'bg-serious-soft text-serious', title: 'Doubtful (unwahrscheinlich)' },
  out: { label: 'O', className: 'bg-critical-soft text-critical', title: 'Out (fällt aus)' },
  ir: { label: 'IR', className: 'bg-critical-soft text-critical', title: 'Injured Reserve' },
  pup: { label: 'PUP', className: 'bg-critical-soft text-critical', title: 'Physically Unable to Perform' },
  sus: { label: 'SUS', className: 'bg-critical-soft text-critical', title: 'Gesperrt' },
  suspension: { label: 'SUS', className: 'bg-critical-soft text-critical', title: 'Gesperrt' },
  'day-to-day': { label: 'DTD', className: 'bg-warning-soft text-warning', title: 'Day-to-Day' },
  probable: { label: 'P', className: 'bg-warning-soft text-warning', title: 'Probable' },
  cov: { label: 'COV', className: 'bg-critical-soft text-critical', title: 'COVID-Liste' },
  na: { label: 'NA', className: 'bg-surface-3 text-ink-2', title: 'Nicht verfügbar' },
}

function injuryStyle(status: string | undefined) {
  if (!status) return undefined
  const key = status.toLowerCase().replace(/\s+/g, '-').replace(/^injured-reserve.*/, 'ir')
  return INJURY_STYLES[key] ?? { label: status.slice(0, 3).toUpperCase(), className: 'bg-surface-3 text-ink-2', title: status }
}

export function InjuryBadge({ status, className }: { status?: string; className?: string }) {
  const style = injuryStyle(status)
  if (!style) return null
  return (
    <span
      title={style.title}
      className={clsx('inline-flex h-4 shrink-0 items-center rounded px-1 text-[10px] leading-none font-bold', style.className, className)}
    >
      {style.label}
      <span className="sr-only"> – {style.title}</span>
    </span>
  )
}

/**
 * Platz eines Teams unter allen Teams: grün = die besten 8, rot = die schlechtesten 8.
 * Kennzahlen ohne Wertung (`direction` null, z. B. Pass-Tendenz) bleiben neutral.
 */
export function RankBadge({ rank, total, direction = true }: { rank: number; total: number; direction?: Direction }) {
  const tone = direction === null ? undefined : rank <= 8 ? 'good' : rank > total - 8 ? 'bad' : undefined
  return (
    <span
      className={clsx(
        'w-12 shrink-0 rounded-full py-0.5 text-center text-xs font-semibold tabular',
        tone === 'good' ? 'bg-good-soft text-good' : tone === 'bad' ? 'bg-critical-soft text-critical' : 'bg-surface-3 text-ink-2',
      )}
      title={direction === null ? `${rank}. höchster Wert von ${total}` : `Platz ${rank} von ${total}`}
    >
      {rank}.
    </span>
  )
}

export function Pill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center rounded-full bg-surface-3 px-2 py-0.5 text-xs font-medium text-ink-2', className)}>
      {children}
    </span>
  )
}
