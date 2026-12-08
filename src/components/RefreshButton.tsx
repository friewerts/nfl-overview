import clsx from 'clsx'
import { formatRelative } from '../lib/format'
import { useNow } from '../hooks/useNow'
import { RefreshIcon } from './icons'

/** Zeigt, wie aktuell die Daten sind, und erlaubt manuelles Neuladen. */
export function RefreshButton({
  updatedAt,
  fetching,
  onRefresh,
  live,
}: {
  updatedAt: number
  fetching: boolean
  onRefresh: () => void
  live?: boolean
}) {
  const now = useNow(15_000)
  return (
    <button
      type="button"
      onClick={onRefresh}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink-2 transition-colors hover:text-ink"
      title="Jetzt aktualisieren"
    >
      <RefreshIcon size={14} className={clsx(fetching && 'animate-spin')} />
      <span className="tabular">
        {updatedAt ? formatRelative(updatedAt, now) : 'Aktualisieren'}
        {live && <span className="hidden sm:inline"> · Live-Updates</span>}
      </span>
    </button>
  )
}
