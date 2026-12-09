import clsx from 'clsx'
import { useEffect, useRef } from 'react'
import type { CalendarWeek } from '../api/types'
import { formatCompactRange } from '../lib/format'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

const SECTION_LABELS: Record<number, string> = { 1: 'Preseason', 2: 'Regular Season', 3: 'Playoffs' }

function weekKey(w: { seasonType: number; week: number }): string {
  return `${w.seasonType}-${w.week}`
}

export function WeekSelector({
  calendar,
  selected,
  current,
  onSelect,
}: {
  calendar: CalendarWeek[]
  selected: { seasonType: number; week: number }
  current?: { seasonType: number; week: number }
  onSelect: (week: CalendarWeek) => void
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const selectedKey = weekKey(selected)
  const index = calendar.findIndex((w) => weekKey(w) === selectedKey)

  // Ausgewählte Woche in die Mitte scrollen
  useEffect(() => {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-week="${selectedKey}"]`)
    if (!el || !scroller.current) return
    const container = scroller.current
    const left = el.offsetLeft - container.clientWidth / 2 + el.clientWidth / 2
    container.scrollTo({ left, behavior: 'smooth' })
  }, [selectedKey, calendar.length])

  const prev = index > 0 ? calendar[index - 1] : undefined
  const next = index >= 0 && index < calendar.length - 1 ? calendar[index + 1] : undefined

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => prev && onSelect(prev)}
        disabled={!prev}
        aria-label="Vorherige Woche"
        className="tap-dim hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-3 disabled:opacity-30 sm:inline-flex"
      >
        <ChevronLeftIcon />
      </button>
      <div
        ref={scroller}
        className="scrollbar-none -mx-4 flex flex-1 snap-x items-center gap-1.5 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0"
        role="listbox"
        aria-label="Spielwoche wählen"
      >
        {calendar.map((w, i) => {
          const key = weekKey(w)
          const active = key === selectedKey
          const isCurrent = current && weekKey(current) === key
          const newSection = i > 0 && calendar[i - 1]!.seasonType !== w.seasonType
          return (
            <div key={key} className="flex shrink-0 items-center gap-1.5">
              {newSection && <span className="mx-1 h-8 w-px bg-line-strong" aria-hidden="true" />}
              <button
                type="button"
                role="option"
                aria-selected={active}
                data-week={key}
                onClick={() => onSelect(w)}
                title={`${SECTION_LABELS[w.seasonType]} · ${w.label}`}
                className={clsx(
                  'tap relative flex h-12 min-w-[3.5rem] snap-center flex-col items-center justify-center rounded-xl border px-2',
                  active
                    ? 'border-transparent bg-accent text-white shadow-sm'
                    : 'border-line bg-surface text-ink hover:border-line-strong',
                )}
              >
                <span className="text-[15px] leading-tight font-bold">{w.shortLabel}</span>
                <span className={clsx('text-[10px] leading-tight whitespace-nowrap tabular', active ? 'text-white/80' : 'text-ink-3')}>
                  {formatCompactRange(w.startDate, w.endDate)}
                </span>
                {isCurrent && !active && (
                  <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-accent" aria-label="aktuelle Woche" />
                )}
              </button>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => next && onSelect(next)}
        disabled={!next}
        aria-label="Nächste Woche"
        className="tap-dim hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-surface-3 disabled:opacity-30 sm:inline-flex"
      >
        <ChevronRightIcon />
      </button>
    </div>
  )
}
