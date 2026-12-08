import { Link, useNavigate, useParams } from 'react-router'
import { useFantasyGameLog, useSleeperPlayer, useSleeperState } from '../api/queries'
import { sleeperHeadshot, sleeperTeam } from '../api/sleeper'
import { FantasyChart } from '../components/FantasyChart'
import { ChevronLeftIcon } from '../components/icons'
import { Headshot, TeamLogo } from '../components/TeamLogo'
import { Card, EmptyState, ErrorState, InjuryBadge, SegmentedControl, SectionTitle, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { fantasyStatLine, formatPoints, SCORING_LABELS, snapShare } from '../lib/fantasy'
import { formatDecimal } from '../lib/format'
import { updateSettings, useSettings } from '../lib/settings'
import { teamPath } from '../lib/teams'
import type { ScoringFormat } from '../api/sleeper'

function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-3.5">
      <div className="text-xs text-ink-2">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-ink-3">{hint}</div>}
    </div>
  )
}

export default function FantasyPlayerPage() {
  const { playerId = '' } = useParams()
  const navigate = useNavigate()
  const { scoring } = useSettings()
  const state = useSleeperState()
  const player = useSleeperPlayer(playerId)
  const season = state.data?.statsSeason
  const log = useFantasyGameLog(playerId, season)
  const p = player.data
  useDocumentTitle(p?.name ?? 'Spieler')

  const team = sleeperTeam(p?.team)
  const isDef = p?.position === 'DEF'
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/fantasy'))

  if (player.error && !player.data) return <ErrorState error={player.error} onRetry={() => void player.refetch()} />
  if (!player.isPending && !p) return <EmptyState title="Spieler nicht gefunden" />

  const totals = log.data?.totals
  const gp = totals?.gp ?? 0
  const points = totals?.pts[scoring] ?? 0
  const average = gp ? points / gp : undefined
  const weeks = log.data?.weeks ?? []
  const best = weeks.reduce<number | undefined>((acc, w) => (acc === undefined || w.pts[scoring] > acc ? w.pts[scoring] : acc), undefined)
  const snaps = totals ? snapShare(totals.stats) : undefined

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={back}
        className="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
      >
        <ChevronLeftIcon size={18} /> Zurück
      </button>

      {player.isPending || !p ? (
        <Skeleton className="h-36 rounded-2xl" />
      ) : (
        <Card className="overflow-hidden">
          <div className="h-1.5" style={{ background: team?.color ?? 'var(--accent)' }} aria-hidden="true" />
          <div className="flex items-center gap-4 p-5">
            {isDef && team ? <TeamLogo team={team} size={80} /> : <Headshot src={sleeperHeadshot(playerId)} name={p.name} size={80} espn={false} />}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-bold tracking-tight">{p.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-2">
                <span className="font-semibold text-ink">{p.position}</span>
                {team && (
                  <Link to={teamPath(team)} className="inline-flex items-center gap-1.5 hover:underline">
                    <TeamLogo team={team} size={18} /> {team.displayName}
                  </Link>
                )}
                {p.number !== undefined && <span>#{p.number}</span>}
                {p.depthChartPosition && p.depthChartOrder && (
                  <span className="rounded bg-surface-3 px-1.5 text-xs font-semibold" title="Depth Chart">
                    {p.depthChartPosition}
                    {p.depthChartOrder}
                  </span>
                )}
              </div>
              {!isDef && (
                <div className="mt-1 text-xs text-ink-3">
                  {[
                    p.age ? `${p.age} Jahre` : undefined,
                    p.heightCm ? `${formatDecimal(p.heightCm / 100, 2)} m` : undefined,
                    p.weightKg ? `${p.weightKg} kg` : undefined,
                    p.college,
                    p.yearsExp !== undefined ? (p.yearsExp === 0 ? 'Rookie' : `${p.yearsExp + 1}. Saison`) : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {p.injuryStatus && (
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <InjuryBadge status={p.injuryStatus} />
                  <span className="text-ink-2">
                    {p.injuryStatus}
                    {p.injuryBodyPart ? ` · ${p.injuryBodyPart}` : ''}
                    {p.injuryNotes ? ` (${p.injuryNotes})` : ''}
                  </span>
                </div>
              )}
            </div>
          </div>
          {p.espnId && (
            <div className="border-t border-line px-5 py-2.5 text-sm">
              <Link to={`/players/${p.espnId}`} className="font-medium text-accent-ink hover:underline">
                Profil & NFL-Statistiken →
              </Link>
            </div>
          )}
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink-2">Fantasy {season ?? ''} · Regular Season</h2>
        <SegmentedControl<ScoringFormat>
          label="Wertung"
          size="sm"
          value={scoring}
          onChange={(s) => updateSettings({ scoring: s })}
          options={(Object.keys(SCORING_LABELS) as ScoringFormat[]).map((k) => ({ value: k, label: SCORING_LABELS[k] }))}
        />
      </div>

      {log.error && !log.data && <ErrorState error={log.error} onRetry={() => void log.refetch()} compact />}
      {log.isPending && <Skeleton className="h-64 rounded-2xl" />}
      {log.data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Punkte" value={formatPoints(points)} hint={totals?.posRank[scoring] ? `${p?.position}${totals.posRank[scoring]} der Saison` : undefined} />
            <StatTile label="Ø pro Spiel" value={average !== undefined ? formatPoints(average) : '–'} />
            <StatTile label="Spiele" value={String(gp)} />
            <StatTile label={snaps !== undefined ? 'Snap-Anteil' : 'Bestwert'} value={snaps !== undefined ? `${snaps} %` : best !== undefined ? formatPoints(best) : '–'} />
          </div>

          {weeks.length > 0 ? (
            <section className="card p-4">
              <h3 className="mb-1 text-sm font-semibold">Punkte pro Woche</h3>
              <p className="mb-3 text-xs text-ink-3">{SCORING_LABELS[scoring]} · Linie = Durchschnitt · – = kein Einsatz</p>
              <FantasyChart
                weeks={weeks.map((w) => ({ week: w.week, points: w.pts[scoring], label: w.opponent ? `vs ${w.opponent}` : undefined }))}
                average={average}
                totalWeeks={Math.max(17, ...weeks.map((w) => w.week))}
              />
            </section>
          ) : (
            <EmptyState title="Noch keine Einsätze in dieser Saison" />
          )}

          {weeks.length > 0 && (
            <section>
              <SectionTitle>Spiele</SectionTitle>
              <div className="card overflow-hidden">
                <table className="w-full text-sm tabular">
                  <caption className="sr-only">Fantasy-Gamelog</caption>
                  <thead>
                    <tr className="border-b border-line text-[11px] text-ink-3">
                      <th scope="col" className="py-2 pl-4 text-left font-medium">Woche</th>
                      <th scope="col" className="py-2 text-left font-medium">Gegner</th>
                      <th scope="col" className="hidden py-2 text-left font-medium sm:table-cell">Statistik</th>
                      <th scope="col" className="py-2 pr-4 text-right font-medium">Pkt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...weeks].reverse().map((w) => {
                      const opp = sleeperTeam(w.opponent)
                      return (
                        <tr key={w.week} className="border-b border-line last:border-0">
                          <td className="py-2 pl-4 text-ink-2">{w.week}</td>
                          <td className="py-2">
                            <span className="flex items-center gap-2">
                              {opp && <TeamLogo team={opp} size={20} />}
                              {w.opponent ?? '–'}
                            </span>
                            <span className="block text-[11px] text-ink-3 sm:hidden">{fantasyStatLine(p?.position, w.stats)}</span>
                          </td>
                          <td className="hidden py-2 text-ink-2 sm:table-cell">{fantasyStatLine(p?.position, w.stats)}</td>
                          <td className="py-2 pr-4 text-right font-semibold">{formatPoints(w.pts[scoring])}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
      <p className="px-1 text-xs text-ink-3">Daten: Sleeper. Fantasy-Punkte nach Sleeper-Standardwertung.</p>
    </div>
  )
}
