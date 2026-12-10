import clsx from 'clsx'
import type { AdvancedSeasonStats } from '../api/types'
import { ADVANCED_METRICS, advancedAsOf, hasFtn, type AdvancedGroup } from '../lib/advancedStats'
import { ChevronDownIcon, InfoIcon } from './icons'

const NFLVERSE_URL = 'https://github.com/nflverse/nflverse-data'
const FTN_URL = 'https://ftndata.com'

const linkClass = 'underline underline-offset-2 hover:text-ink'

/** Quellenangabe für die Advanced Stats – die nflverse-Daten stehen unter CC BY 4.0 */
export function AdvancedStatsSource({ stats }: { stats: AdvancedSeasonStats }) {
  return (
    <>
      {advancedAsOf(stats)} · Quelle:{' '}
      <a href={NFLVERSE_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
        nflverse
      </a>{' '}
      (Play-by-Play, EPA-Modell von nflfastR, CC BY 4.0), täglich aktualisiert
    </>
  )
}

/**
 * Quellenangabe für die Tendenzen aus dem FTN-Charting. Es steht unter CC BY-SA 4.0
 * und verlangt die Nennung „FTN Data via nflverse“; was daraus berechnet wird, steht
 * unter derselben Lizenz.
 */
export function FtnSource({ stats }: { stats: AdvancedSeasonStats }) {
  if (!hasFtn(stats)) return <>Play Action, Motion, Blitz &amp; Co. folgen, sobald das FTN-Charting für diese Saison vorliegt.</>
  return (
    <>
      Charting:{' '}
      <a href={FTN_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
        FTN Data
      </a>{' '}
      via{' '}
      <a href={NFLVERSE_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
        nflverse
      </a>{' '}
      (CC BY-SA 4.0) · {stats.ftnGames === stats.games ? `alle ${stats.games} Spiele` : `${stats.ftnGames} von ${stats.games} Spielen`}
    </>
  )
}

const GROUPS: Record<AdvancedGroup, { title: string; note: string }> = {
  efficiency: {
    title: 'Effizienz',
    note:
      'Gezählt werden Dropbacks (Pässe, Sacks, Scrambles) und Läufe – ohne Kneels, Spikes und Two-Point-Versuche. Bei der Defense ' +
      'stehen die Werte der Gegner: Dort sind niedrige Werte gut, nur die Sack-Quote soll hoch sein.',
  },
  tendency: {
    title: 'Tendenzen',
    note:
      'Tendenzen beschreiben die Spielweise und sind keine Wertung: Platz 1 hat schlicht den höchsten Wert. ' +
      'Gewertet werden allein die EPA-Werte – bei der Defense sind niedrige gut. Play Action, Motion & Co. stammen aus dem ' +
      'FTN-Charting, für das FTN jedes Play auf Video auswertet; gezählt werden wie bei der Effizienz Dropbacks und Läufe.',
  },
}

const SUMMARY: Record<string, string> = {
  efficiency: 'Was bedeuten EPA, Success Rate & Co.?',
  tendency: 'Was bedeuten PROE, Play Action & Co.?',
  'efficiency,tendency': 'Was bedeuten EPA, Play Action & Co.?',
}

/** Aufklappbare Erklärung der Kennzahlen – die aus dem FTN-Charting nur mit `ftn` */
export function AdvancedGlossary({ groups, ftn = false, className }: { groups: AdvancedGroup[]; ftn?: boolean; className?: string }) {
  return (
    <details className={clsx('group card text-sm', className)}>
      <summary className="tap-dim flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <InfoIcon size={16} className="shrink-0 text-ink-3" />
        <span className="flex-1">{SUMMARY[groups.join(',')] ?? SUMMARY.efficiency}</span>
        <ChevronDownIcon size={16} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-5 border-t border-line px-4 pt-3 pb-4">
        {groups.map((group) => (
          <section key={group} aria-label={groups.length > 1 ? GROUPS[group].title : undefined}>
            {groups.length > 1 && <h4 className="mb-2 text-xs font-semibold tracking-wide text-ink-3 uppercase">{GROUPS[group].title}</h4>}
            <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {ADVANCED_METRICS.filter((m) => m.group === group && (ftn || !m.ftn)).map((m) => (
                <div key={m.key}>
                  <dt className="font-medium">
                    {m.label}
                    {m.short !== m.label && <span className="ml-1.5 text-xs font-normal text-ink-3">{m.short}</span>}
                  </dt>
                  <dd className="mt-0.5 text-ink-2">{m.description}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-ink-3">{GROUPS[group].note}</p>
          </section>
        ))}
      </div>
    </details>
  )
}
