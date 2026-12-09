import { Link } from 'react-router'
import { useFantasyWeek } from '../../api/queries'
import { FANTASY_POSITIONS, sleeperHeadshot, type FantasyPlayerRow } from '../../api/sleeper'
import type { Game } from '../../api/types'
import { fantasyStatLine, formatPoints, SCORING_LABELS } from '../../lib/fantasy'
import { useSettings } from '../../lib/settings'
import { teamByAbbr } from '../../lib/teams'
import { Headshot, TeamLogo } from '../TeamLogo'
import { EmptyState, ErrorState, InjuryBadge, SkeletonList } from '../ui'

/** Top-Fantasy-Performer eines Spiels (Sleeper-Stat-Feed der Woche, gefiltert auf beide Teams). */
export function GameFantasy({ game }: { game: Game }) {
  const { scoring } = useSettings()
  const supported = game.seasonType === 2 && game.state !== 'pre'
  const { data, error, isPending, refetch } = useFantasyWeek(game.season, game.week, FANTASY_POSITIONS, {
    live: game.state === 'in',
    enabled: supported,
  })

  if (!supported) {
    return (
      <EmptyState title="Fantasy-Punkte ab Kickoff">
        Fantasy-Punkte (via Sleeper) gibt es für Spiele der Regular Season, sobald sie laufen.
      </EmptyState>
    )
  }
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} compact />
  if (isPending) return <SkeletonList rows={3} />

  const teams = new Set([game.home.team.abbr, game.away.team.abbr])
  const rows: FantasyPlayerRow[] = (data ?? [])
    .filter((r) => r.team && teams.has(r.team))
    .sort((a, b) => b.pts[scoring] - a.pts[scoring])
    .slice(0, 12)

  if (rows.length === 0) return <EmptyState title="Noch keine Fantasy-Punkte" />

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-xs text-ink-2">
        <span>Top-Performer · {SCORING_LABELS[scoring]}</span>
        <span>Quelle: Sleeper</span>
      </div>
      <ol className="divide-y divide-line">
        {rows.map((r, i) => {
          const team = teamByAbbr(r.team)
          return (
            <li key={r.playerId}>
              <Link to={`/fantasy/${r.playerId}`} className="tap-row flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                <span className="w-5 text-right text-xs text-ink-3 tabular">{i + 1}</span>
                {r.position === 'DEF' && team ? (
                  <TeamLogo team={team} size={36} />
                ) : (
                  <Headshot src={sleeperHeadshot(r.playerId)} name={r.name} size={36} espn={false} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className="truncate">{r.name}</span>
                    <span className="shrink-0 text-xs font-normal text-ink-3">
                      {r.position} · {r.team}
                    </span>
                    <InjuryBadge status={r.injuryStatus} />
                  </div>
                  <div className="truncate text-xs text-ink-2 tabular">{fantasyStatLine(r.position, r.stats)}</div>
                </div>
                <span className="text-base font-bold tabular">{formatPoints(r.pts[scoring])}</span>
              </Link>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
