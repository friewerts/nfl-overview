import clsx from 'clsx'
import { Link } from 'react-router'
import type { Competitor, Game } from '../../api/types'
import { formatDay } from '../../lib/format'
import { gameStatusLabel, periodLabel } from '../../lib/game'
import { teamPath } from '../../lib/teams'
import { TeamLogo } from '../TeamLogo'
import { LiveBadge } from '../ui'

function HeroTeam({ competitor, game, align }: { competitor: Competitor; game: Game; align: 'left' | 'right' }) {
  const { team, record } = competitor
  const hasBall = game.state === 'in' && game.situation?.possessionTeamId === team.id
  return (
    <Link
      to={teamPath(team)}
      className={clsx('group flex min-w-0 flex-1 flex-col items-center gap-2 text-center sm:flex-row sm:gap-4', align === 'right' && 'sm:flex-row-reverse sm:text-right', align === 'left' && 'sm:text-left')}
    >
      <TeamLogo team={team} size={64} className="h-12 w-12 sm:h-16 sm:w-16" />
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold group-hover:underline sm:text-lg">
          <span className="sm:hidden">{team.shortName}</span>
          <span className="hidden sm:inline">{team.displayName}</span>
        </div>
        <div className="text-xs text-ink-3 tabular">
          {record ?? ''}
          {competitor.timeouts !== undefined && game.state === 'in' && (
            <span className="ml-1.5 inline-flex gap-0.5 align-middle" aria-label={`${competitor.timeouts} Timeouts`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={clsx('h-1 w-2.5 rounded-full', i < competitor.timeouts! ? 'bg-warning' : 'bg-surface-3')} />
              ))}
            </span>
          )}
        </div>
        {hasBall && (
          <div className={clsx('mt-0.5 text-[11px] font-semibold', game.situation?.isRedZone ? 'text-critical' : 'text-accent-ink')}>
            ● Ballbesitz{game.situation?.isRedZone ? ' · Red Zone' : ''}
          </div>
        )}
      </div>
    </Link>
  )
}

export function GameHero({ game }: { game: Game }) {
  const status = gameStatusLabel(game)
  const showScores = game.state !== 'pre' && game.away.score !== null
  return (
    <div className="card overflow-hidden" data-large-title={`${game.away.team.abbr} @ ${game.home.team.abbr}`}>
      <div
        className="h-1"
        style={{ background: `linear-gradient(90deg, ${game.away.team.color} 0 50%, ${game.home.team.color} 50% 100%)` }}
        aria-hidden="true"
      />
      {game.note && <div className="px-4 pt-3 text-center text-xs font-semibold tracking-wide text-ink-2 uppercase">{game.note}</div>}
      <div className="flex items-center gap-2 px-3 py-5 sm:px-6 sm:py-7">
        <HeroTeam competitor={game.away} game={game} align="left" />
        <div className="flex shrink-0 flex-col items-center gap-1 px-1">
          {showScores ? (
            <div className="flex items-center gap-3 text-4xl font-bold tracking-tight tabular sm:gap-5 sm:text-5xl">
              <span className={clsx(game.state === 'post' && !game.away.winner && 'text-ink-3')}>{game.away.score}</span>
              <span className="text-xl text-ink-3 sm:text-2xl">–</span>
              <span className={clsx(game.state === 'post' && !game.home.winner && 'text-ink-3')}>{game.home.score}</span>
            </div>
          ) : (
            <div className="text-3xl font-bold tracking-tight tabular sm:text-4xl">{status.primary}</div>
          )}
          <div className="flex items-center gap-2 text-sm text-ink-2">
            {status.live && <LiveBadge />}
            {showScores ? <span className="font-medium tabular">{status.primary}</span> : <span>{formatDay(game.date)}</span>}
          </div>
        </div>
        <HeroTeam competitor={game.home} game={game} align="right" />
      </div>
      {showScores && <Linescore game={game} />}
    </div>
  )
}

export function Linescore({ game }: { game: Game }) {
  const periods = Math.max(4, game.away.linescores.length, game.home.linescores.length)
  const cols = Array.from({ length: periods }, (_, i) => i + 1)
  const rows = [game.away, game.home]
  return (
    <div className="overflow-x-auto border-t border-line">
      <table className="mx-auto w-full max-w-md text-sm tabular">
        <caption className="sr-only">Punkte pro Viertel</caption>
        <thead>
          <tr className="text-xs text-ink-3">
            <th scope="col" className="py-2 pl-4 text-left font-medium">Team</th>
            {cols.map((p) => (
              <th key={p} scope="col" className="px-2 py-2 text-center font-medium">
                {periodLabel(p)}
              </th>
            ))}
            <th scope="col" className="py-2 pr-4 pl-2 text-center font-semibold text-ink-2">Ges.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.team.id} className="border-t border-line">
              <th scope="row" className="py-1.5 pl-4 text-left font-semibold">
                {c.team.abbr}
              </th>
              {cols.map((p) => (
                <td key={p} className="px-2 py-1.5 text-center text-ink-2">
                  {c.linescores[p - 1] ?? (game.state === 'post' || p < game.status.period ? '0' : '–')}
                </td>
              ))}
              <td className="py-1.5 pr-4 pl-2 text-center font-bold">{c.score ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
