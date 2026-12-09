import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useFantasySeason, usePlayerGameLog, usePlayerProfile, useSleeperState } from '../api/queries'
import { FANTASY_POSITIONS, findFantasyMatch, type FantasyPosition } from '../api/sleeper'
import type { GameLog, GameLogRow } from '../api/player'
import { SparklesIcon } from '../components/icons'
import { Headshot, TeamLogo } from '../components/TeamLogo'
import { Card, EmptyState, ErrorState, InjuryBadge, ScrollX, SegmentedControl, SectionTitle, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatPoints, SCORING_LABELS } from '../lib/fantasy'
import { formatShortDay, localizeNumber, localizeRank, metricHeight, metricWeight } from '../lib/format'
import { useSettings } from '../lib/settings'
import { teamPath } from '../lib/teams'

/** ESPN liefert das Geburtsdatum als "17/9/1995" */
function germanDate(text: string | undefined): string | undefined {
  const m = text && /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text)
  return m ? `${m[1]!.padStart(2, '0')}.${m[2]!.padStart(2, '0')}.${m[3]}` : text
}

/** "10th Season" → "10. Saison" */
function germanExperience(text: string | undefined): string | undefined {
  const m = text && /^(\d+)(st|nd|rd|th) Season$/i.exec(text)
  return m ? `${m[1]}. Saison` : text
}

/** Fantasy-Kurzinfo zum ESPN-Spieler über den Namensabgleich mit Sleeper */
function FantasyTeaser({ name, position, teamAbbr }: { name: string; position?: string; teamAbbr?: string }) {
  const { scoring } = useSettings()
  const fantasyPosition = (FANTASY_POSITIONS as string[]).includes(position ?? '') ? (position as FantasyPosition) : undefined
  const state = useSleeperState()
  const season = useFantasySeason(fantasyPosition ? state.data?.statsSeason : undefined, fantasyPosition)
  const match = season.data ? findFantasyMatch(season.data, name, teamAbbr) : undefined
  if (!fantasyPosition || !match) return null
  const ppg = match.gp ? match.pts[scoring] / match.gp : 0
  return (
    <Link to={`/fantasy/${match.playerId}`} className="card tap flex items-center gap-3 p-4 hover:border-line-strong">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
        <SparklesIcon size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">
          Fantasy {state.data?.statsSeason}: {formatPoints(match.pts[scoring])} Punkte
        </div>
        <div className="text-xs text-ink-2">
          {SCORING_LABELS[scoring]} · Ø {formatPoints(ppg)} pro Spiel
          {match.posRank[scoring] ? ` · ${match.position}${match.posRank[scoring]}` : ''}
        </div>
      </div>
      <span className="text-sm font-medium text-accent-ink">Details →</span>
    </Link>
  )
}

const RESULT_LETTER: Record<string, string> = { W: 'S', L: 'N', T: 'U' }

function resultClass(result: string | undefined): string {
  return result === 'W' ? 'text-good' : result === 'L' ? 'text-critical' : 'text-ink-2'
}

/** Bilanz aus den Spielergebnissen, z. B. "9-3" bzw. "9-3-1" mit Unentschieden */
function seasonRecord(rows: GameLogRow[]): string | undefined {
  const count = (r: string) => rows.filter((row) => row.result === r).length
  const [w, l, t] = [count('W'), count('L'), count('T')]
  if (w + l + t === 0) return undefined
  return t ? `${w}-${l}-${t}` : `${w}-${l}`
}

function GameLogTable({ log }: { log: GameLog }) {
  const [seasonIndex, setSeasonIndex] = useState(0)
  const season = log.seasons[seasonIndex] ?? log.seasons[0]
  if (!season) return <EmptyState title="Keine Spiele in dieser Saison" />
  const columns = log.groups.flatMap((g) => g.columns.map((c, i) => ({ group: g.label, label: c, first: i === 0 })))
  const hasResults = season.rows.some((r) => r.result)
  const record = seasonRecord(season.rows)
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-semibold tracking-wide text-ink-2 uppercase">Gamelog</h2>
        {log.seasons.length > 1 && (
          <SegmentedControl
            label="Saisonteil"
            size="sm"
            value={String(seasonIndex)}
            onChange={(v) => setSeasonIndex(Number(v))}
            options={log.seasons.map((s, i) => ({ value: String(i), label: s.label }))}
          />
        )}
      </div>
      <div className="card overflow-hidden">
        <ScrollX>
          <table className="w-full text-sm tabular">
            <caption className="sr-only">Gamelog {season.label}</caption>
            <thead>
              <tr className="text-[10px] tracking-wide text-ink-3 uppercase">
                <th className="sticky-edge sticky left-0 z-10 bg-surface" />
                {hasResults && <th />}
                {log.groups.map((g) => (
                  <th key={g.name} colSpan={g.columns.length} scope="colgroup" className="border-l border-line px-2 pt-2 text-left font-semibold">
                    {g.label}
                  </th>
                ))}
              </tr>
              <tr className="border-b border-line text-[11px] text-ink-3">
                <th scope="col" className="sticky-edge sticky left-0 z-10 bg-surface py-2 pr-3 pl-4 text-left font-medium">
                  Spiel
                </th>
                {hasResults && (
                  <th scope="col" className="px-2 py-2 text-left font-medium">
                    Ergebnis
                  </th>
                )}
                {columns.map((c, i) => (
                  <th key={i} scope="col" className={`px-2 py-2 text-right font-medium whitespace-nowrap ${c.first ? 'border-l border-line' : ''}`}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...season.rows].reverse().map((r) => (
                <tr key={r.eventId} className="border-b border-line last:border-0">
                  {/* Feste Spalte bewusst schmal: Woche, @/vs und Gegner. Feste Breiten + shrink-0,
                      damit die Zeilen untereinander fluchten (sonst staucht die breiteste Zeile ihre Spans). */}
                  <th scope="row" className="sticky-edge sticky left-0 z-10 bg-surface py-2 pr-3 pl-4 text-left font-medium whitespace-nowrap">
                    <Link to={`/game/${r.eventId}`} className="flex items-center gap-1.5 hover:underline">
                      <span className="w-7 shrink-0 text-xs text-ink-3">{r.week ? `W${r.week}` : formatShortDay(r.date)}</span>
                      <span className="w-4 shrink-0 text-center text-[11px] text-ink-3">{r.atVs}</span>
                      {r.opponent && <TeamLogo team={r.opponent} size={18} />}
                      <span>{r.opponent?.abbr}</span>
                    </Link>
                  </th>
                  {hasResults && (
                    <td className={`px-2 py-2 text-xs font-semibold whitespace-nowrap ${resultClass(r.result)}`}>
                      {r.result && `${RESULT_LETTER[r.result] ?? r.result} ${r.score ?? ''}`}
                    </td>
                  )}
                  {r.stats.map((s, i) => (
                    <td key={i} className={`px-2 py-2 text-right text-ink-2 ${columns[i]?.first ? 'border-l border-line' : ''}`}>
                      {localizeNumber(s)}
                    </td>
                  ))}
                </tr>
              ))}
              {season.totals && (
                <tr className="bg-surface-2 font-semibold">
                  <th scope="row" className="sticky-edge sticky left-0 z-10 bg-surface-2 py-2 pr-3 pl-4 text-left">
                    Gesamt
                  </th>
                  {hasResults && <td className="px-2 py-2 text-xs whitespace-nowrap text-ink-2">{record}</td>}
                  {season.totals.map((s, i) => (
                    <td key={i} className={`px-2 py-2 text-right ${columns[i]?.first ? 'border-l border-line' : ''}`}>
                      {localizeNumber(s)}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </ScrollX>
      </div>
    </section>
  )
}

export default function PlayerPage() {
  const { id = '' } = useParams()
  const profile = usePlayerProfile(id)
  const gamelog = usePlayerGameLog(id)
  const p = profile.data
  useDocumentTitle(p?.name ?? 'Spieler')

  return (
    <div className="space-y-5">
      {profile.error && !p && <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />}
      {profile.isPending && <Skeleton className="h-40 rounded-2xl" />}

      {p && (
        <>
          <Card className="overflow-hidden">
            <div className="h-1.5" style={{ background: p.team?.color ?? 'var(--accent)' }} aria-hidden="true" />
            <div className="flex items-center gap-4 p-5">
              <Headshot src={p.headshot} name={p.name} size={88} />
              <div className="min-w-0 flex-1">
                <h1 data-large-title className="truncate text-2xl font-bold tracking-tight">
                  {p.name}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                  {p.jersey && <span className="font-semibold text-ink">#{p.jersey}</span>}
                  <span>{p.positionName ?? p.position}</span>
                  {p.team && (
                    <Link to={teamPath(p.team)} className="inline-flex items-center gap-1.5 hover:underline">
                      <TeamLogo team={p.team} size={18} /> {p.team.displayName}
                    </Link>
                  )}
                </div>
                {p.injury && (
                  <div className="mt-2 flex items-center gap-2 text-sm">
                    <InjuryBadge status={p.injury} /> <span className="text-ink-2">{p.injury}</span>
                  </div>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line px-5 py-4 text-sm sm:grid-cols-3">
              {[
                ['Alter', p.age ? `${p.age} Jahre` : undefined],
                ['Größe', metricHeight(p.height)],
                ['Gewicht', metricWeight(p.weight)],
                ['Geburtstag', germanDate(p.birthDate)],
                ['Geburtsort', p.birthPlace],
                ['College', p.college],
                ['Erfahrung', germanExperience(p.experience)],
                ['Draft', p.draft?.replace('Rd', 'Runde').replace('Pk', 'Pick')],
                ['Status', p.status === 'Active' ? 'Aktiv' : p.status],
              ]
                .filter((row): row is [string, string] => Boolean(row[1]))
                .map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-ink-3">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
            </dl>
          </Card>

          {p.summary.length > 0 && (
            <section>
              <SectionTitle>{p.summaryTitle?.replace('regular season stats', 'Regular Season') ?? 'Saison'}</SectionTitle>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {p.summary.map((s) => (
                  <div key={s.label} className="card p-3.5">
                    <div className="text-xs text-ink-2">{s.label}</div>
                    <div className="mt-1 text-2xl font-semibold tracking-tight">{localizeNumber(s.value)}</div>
                    {s.rank && <div className="mt-0.5 text-[11px] text-ink-3">Rang {localizeRank(s.rank)} in der NFL</div>}
                  </div>
                ))}
              </div>
            </section>
          )}

          <FantasyTeaser name={p.name} position={p.position} teamAbbr={p.team?.abbr} />

          {gamelog.isPending && <Skeleton className="h-64 rounded-2xl" />}
          {gamelog.error && !gamelog.data && <ErrorState error={gamelog.error} onRetry={() => void gamelog.refetch()} compact />}
          {gamelog.data && gamelog.data.seasons.length > 0 && <GameLogTable log={gamelog.data} />}
          {gamelog.data && gamelog.data.seasons.length === 0 && <EmptyState title="Noch keine Spiele in dieser Saison" />}
        </>
      )}
    </div>
  )
}
