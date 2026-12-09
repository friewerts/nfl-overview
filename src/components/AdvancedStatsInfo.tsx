import clsx from 'clsx'
import type { AdvancedSeasonStats } from '../api/types'
import { ADVANCED_METRICS, advancedAsOf } from '../lib/advancedStats'
import { ChevronDownIcon, InfoIcon } from './icons'

const NFLVERSE_URL = 'https://github.com/nflverse/nflverse-data'

/** Quellenangabe für die Advanced Stats – die nflverse-Daten stehen unter CC BY 4.0 */
export function AdvancedStatsSource({ stats }: { stats: AdvancedSeasonStats }) {
  return (
    <>
      {advancedAsOf(stats)} · Quelle:{' '}
      <a href={NFLVERSE_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
        nflverse
      </a>{' '}
      (Play-by-Play, EPA-Modell von nflfastR, CC BY 4.0), täglich aktualisiert
    </>
  )
}

/** Aufklappbare Erklärung aller Kennzahlen */
export function AdvancedGlossary({ className }: { className?: string }) {
  return (
    <details className={clsx('group card text-sm', className)}>
      <summary className="tap-dim flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <InfoIcon size={16} className="shrink-0 text-ink-3" />
        <span className="flex-1">Was bedeuten EPA, Success Rate &amp; Co.?</span>
        <ChevronDownIcon size={16} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line px-4 pt-3 pb-4">
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {ADVANCED_METRICS.map((m) => (
            <div key={m.key}>
              <dt className="font-medium">
                {m.label}
                {m.short !== m.label && <span className="ml-1.5 text-xs font-normal text-ink-3">{m.short}</span>}
              </dt>
              <dd className="mt-0.5 text-ink-2">{m.description}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-ink-3">
          Gezählt werden Dropbacks (Pässe, Sacks, Scrambles) und Läufe – ohne Kneels, Spikes und Two-Point-Versuche. Bei der Defense
          stehen die Werte der Gegner: Dort sind niedrige Werte gut, nur die Sack-Quote soll hoch sein.
        </p>
      </div>
    </details>
  )
}
