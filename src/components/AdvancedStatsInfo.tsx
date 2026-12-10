import clsx from 'clsx'
import type { ReactNode } from 'react'
import type { AdvancedSeasonStats, GameAdvancedStats, GamePlayerStats } from '../api/types'
import {
  ADVANCED_METRICS,
  advancedAsOf,
  gameSourceUsed,
  hasValues,
  metricsFor,
  sourceUsed,
  type AdvancedGroup,
  type AdvancedMetricKey,
  type AdvancedSide,
  type AdvancedSource,
} from '../lib/advancedStats'
import type { PlayerCategory, PlayerCategoryInfo } from '../lib/gamePlayerStats'
import { ChevronDownIcon, InfoIcon } from './icons'

const SOURCE_URLS = {
  nflverse: 'https://github.com/nflverse/nflverse-data',
  ftn: 'https://ftndata.com',
  pfr: 'https://www.pro-football-reference.com',
  ngs: 'https://nextgenstats.nfl.com',
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">
      {children}
    </a>
  )
}

function coverage(covered: number | undefined, games: number): string {
  return covered === games ? `alle ${games} Spiele` : `${covered ?? 0} von ${games} Spielen`
}

/**
 * Quellenangaben der Advanced Stats – nur die Quellen, aus denen gerade Werte zu sehen sind
 * (Gruppen und, falls angegeben, Seite). Die nflverse-Daten stehen unter CC BY 4.0; das
 * FTN-Charting unter CC BY-SA 4.0 und verlangt die Nennung „FTN Data via nflverse“, was
 * daraus berechnet wird, steht unter derselben Lizenz. `ftnPending`: Hinweis, solange das
 * FTN-Charting fehlt.
 */
export function AdvancedSources({
  stats,
  groups,
  side,
  ftnPending = true,
  className,
}: {
  stats: AdvancedSeasonStats
  groups: AdvancedGroup[]
  side?: AdvancedSide
  ftnPending?: boolean
  className?: string
}) {
  const sides: AdvancedSide[] = side ? [side] : ['off', 'def']
  const shown = groups.flatMap((group) => sides.flatMap((s) => metricsFor(s, group, stats)))
  const uses = (source: AdvancedSource) => shown.some((m) => m.source === source)
  return (
    <div className={clsx('space-y-1', className)}>
      <p>
        {advancedAsOf(stats)} · Quelle: <SourceLink href={SOURCE_URLS.nflverse}>nflverse</SourceLink> (Play-by-Play, EPA-Modell von nflfastR, CC BY
        4.0), täglich aktualisiert
      </p>
      {uses('pfr') && (
        <p>
          Pressures: <SourceLink href={SOURCE_URLS.pfr}>Pro Football Reference</SourceLink> via <SourceLink href={SOURCE_URLS.nflverse}>nflverse</SourceLink>{' '}
          · {coverage(stats.pressureGames, stats.games)}
        </p>
      )}
      {uses('ngs') && (
        <p>
          Time to Throw: <SourceLink href={SOURCE_URLS.ngs}>NFL Next Gen Stats</SourceLink> via <SourceLink href={SOURCE_URLS.nflverse}>nflverse</SourceLink>
        </p>
      )}
      {uses('ftn') && (
        <p>
          Charting: <SourceLink href={SOURCE_URLS.ftn}>FTN Data</SourceLink> via <SourceLink href={SOURCE_URLS.nflverse}>nflverse</SourceLink> (CC BY-SA 4.0)
          · {coverage(stats.ftnGames, stats.games)}
        </p>
      )}
      {ftnPending && groups.includes('tendency') && !sourceUsed(stats, 'ftn') && (
        <p>Play Action, Motion, Blitz &amp; Co. folgen, sobald das FTN-Charting für diese Saison vorliegt.</p>
      )}
    </div>
  )
}

/** Quellenangaben der Werte pro Spiel – nur die Quellen, die im Spiel Werte geliefert haben */
export function GameAdvancedSources({ stats }: { stats: GameAdvancedStats }) {
  const nflverse = <SourceLink href={SOURCE_URLS.nflverse}>nflverse</SourceLink>
  return (
    <p>
      Quelle: {nflverse} (Play-by-Play, EPA-Modell von nflfastR, CC BY 4.0)
      {gameSourceUsed(stats, 'pfr') && (
        <>
          {' '}
          · Pressures: <SourceLink href={SOURCE_URLS.pfr}>Pro Football Reference</SourceLink>
        </>
      )}
      {gameSourceUsed(stats, 'ngs') && (
        <>
          {' '}
          · Time to Throw: <SourceLink href={SOURCE_URLS.ngs}>NFL Next Gen Stats</SourceLink>
        </>
      )}
      {gameSourceUsed(stats, 'ftn') && (
        <>
          {' '}
          · Charting: <SourceLink href={SOURCE_URLS.ftn}>FTN Data</SourceLink> via {nflverse} (CC BY-SA 4.0)
        </>
      )}
    </p>
  )
}

/** Quellenangaben der Spielerwerte – Pro Football Reference und Next Gen Stats nur, wenn sie Werte geliefert haben */
export function GamePlayerSources({ stats }: { stats: GamePlayerStats }) {
  const nflverse = <SourceLink href={SOURCE_URLS.nflverse}>nflverse</SourceLink>
  const teams = [stats.away, stats.home]
  const pfr = teams.some((t) => t.passRush.length > 0 || t.passing.some((p) => p.pressureRate !== undefined))
  const ngs = teams.some((t) => t.passing.some((p) => p.timeToThrow !== undefined))
  return (
    <p>
      Quelle: {nflverse} (Play-by-Play, EPA-Modell von nflfastR, CC BY 4.0; Namen aus den Rostern)
      {pfr && (
        <>
          {' '}
          · Pressures: <SourceLink href={SOURCE_URLS.pfr}>Pro Football Reference</SourceLink>
        </>
      )}
      {ngs && (
        <>
          {' '}
          · Time to Throw: <SourceLink href={SOURCE_URLS.ngs}>NFL Next Gen Stats</SourceLink>
        </>
      )}
    </p>
  )
}

/** Aufklappbarer Kasten für Erklärungen */
function GlossaryDetails({ summary, className, children }: { summary: ReactNode; className?: string; children: ReactNode }) {
  return (
    <details className={clsx('group card text-sm', className)}>
      <summary className="tap-dim flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <InfoIcon size={16} className="shrink-0 text-ink-3" />
        <span className="flex-1">{summary}</span>
        <ChevronDownIcon size={16} className="shrink-0 text-ink-3 transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-5 border-t border-line px-4 pt-3 pb-4">{children}</div>
    </details>
  )
}

/** Erklärung der Spalten in den Spielerwerten – nur die Kategorien und Spalten, die zu sehen sind */
export function PlayerGlossary({ categories }: { categories: PlayerCategoryInfo<PlayerCategory>[] }) {
  return (
    <GlossaryDetails summary="Was bedeuten DB, EPA, aDOT & Co.?">
      <p className="text-ink-2">
        EPA (Expected Points Added) misst, wie viele Punkte ein Play wert war – gemessen an Down, Distanz und Feldposition vorher und nachher.
        Gezählt werden wie im Boxscore nur tatsächlich gelaufene Spielzüge, ohne durch Strafen aufgehobene Plays und Two-Point-Versuche. Die
        Summen können deshalb leicht von den Team-Werten abweichen, die aufgehobene Plays mitzählen.
      </p>
      {categories.map((category) => (
        <section key={category.key} aria-label={category.title}>
          <h4 className="mb-2 text-xs font-semibold tracking-wide text-ink-3 uppercase">{category.title}</h4>
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {category.columns.map((c) => (
              <div key={c.key}>
                <dt className="font-medium">
                  {c.label}
                  {c.short !== c.label && <span className="ml-1.5 text-xs font-normal text-ink-3">{c.short}</span>}
                </dt>
                <dd className="mt-0.5 text-ink-2">{c.description}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </GlossaryDetails>
  )
}

const GROUPS: Record<AdvancedGroup, { title: string; note: string }> = {
  efficiency: {
    title: 'Effizienz',
    note:
      'Gezählt werden Dropbacks (Pässe, Sacks, Scrambles) und Läufe – ohne Kneels, Spikes und Two-Point-Versuche. Bei der Defense ' +
      'stehen die Werte der Gegner: Dort sind niedrige Werte gut, nur Sack-Quote, Pressure-Quote und Sacks pro Pressure sollen hoch sein.',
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

/**
 * Aufklappbare Erklärung der Kennzahlen – mit `stats` nur die, zu denen es Werte gibt,
 * mit `keys` nur diese. `notes`: die Hinweise je Gruppe (zur Saison-Rangliste) zeigen.
 */
export function AdvancedGlossary({
  groups,
  stats,
  keys,
  notes = true,
  className,
}: {
  groups: AdvancedGroup[]
  stats?: AdvancedSeasonStats
  keys?: AdvancedMetricKey[]
  notes?: boolean
  className?: string
}) {
  return (
    <GlossaryDetails summary={SUMMARY[groups.join(',')] ?? SUMMARY.efficiency} className={className}>
      {groups.map((group) => (
        <section key={group} aria-label={groups.length > 1 ? GROUPS[group].title : undefined}>
          {groups.length > 1 && <h4 className="mb-2 text-xs font-semibold tracking-wide text-ink-3 uppercase">{GROUPS[group].title}</h4>}
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {ADVANCED_METRICS.filter(
              (m) => m.group === group && (!keys || keys.includes(m.key)) && (!m.source || !stats || hasValues(stats, m)),
            ).map((m) => (
              <div key={m.key}>
                <dt className="font-medium">
                  {m.label}
                  {m.short !== m.label && <span className="ml-1.5 text-xs font-normal text-ink-3">{m.short}</span>}
                </dt>
                <dd className="mt-0.5 text-ink-2">{m.description}</dd>
              </div>
            ))}
          </dl>
          {notes && <p className="mt-3 text-xs text-ink-3">{GROUPS[group].note}</p>}
        </section>
      ))}
    </GlossaryDetails>
  )
}
