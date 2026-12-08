import clsx from 'clsx'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Competitor, Game } from '../api/types'
import { gameStatusLabel } from '../lib/game'
import { TeamLogo } from './TeamLogo'
import { LiveBadge } from './ui'
import { StarIcon } from './icons'

/** Liefert einen Zähler, der sich erhöht, sobald sich `value` ändert (für Highlight-Animationen). */
function useChangeCounter(value: unknown): number {
  const [prev, setPrev] = useState(value)
  const [count, setCount] = useState(0)
  if (!Object.is(prev, value)) {
    setPrev(value)
    setCount((c) => c + 1)
  }
  return count
}

function TeamRow({
  competitor,
  game,
  favorite,
}: {
  competitor: Competitor
  game: Game
  favorite: boolean
}) {
  const { team, score, winner, record } = competitor
  const loser = game.state === 'post' && !winner && score !== null && game.home.score !== game.away.score
  const hasBall = game.state === 'in' && game.situation?.possessionTeamId === team.id
  const flash = useChangeCounter(score)

  return (
    <div className={clsx('flex items-center gap-3', loser && 'text-ink-3')}>
      <TeamLogo team={team} size={30} />
      <div className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className={clsx('truncate text-[15px] font-semibold', !loser && 'text-ink')} title={team.displayName}>
          {team.shortName}
        </span>
        {favorite && <StarIcon filled size={12} className="shrink-0 text-warning" aria-label="Lieblingsteam" />}
        {record && <span className="shrink-0 text-xs text-ink-3 tabular">{record}</span>}
        {hasBall && (
          <span
            className={clsx('h-2 w-2 shrink-0 rounded-full', game.situation?.isRedZone ? 'bg-critical' : 'bg-accent')}
            title={game.situation?.isRedZone ? 'Ballbesitz · Red Zone' : 'Ballbesitz'}
          >
            <span className="sr-only">{game.situation?.isRedZone ? 'Ballbesitz, Red Zone' : 'Ballbesitz'}</span>
          </span>
        )}
      </div>
      {score !== null && (
        <span
          key={flash}
          className={clsx(
            'min-w-[2.25rem] rounded-md px-1 text-right text-xl font-bold tabular',
            flash > 0 && game.state === 'in' && 'score-flash',
            winner && game.state === 'post' && 'text-ink',
          )}
        >
          {score}
        </span>
      )}
    </div>
  )
}

export function GameCard({ game, favoriteTeamId }: { game: Game; favoriteTeamId?: string | null }) {
  const status = gameStatusLabel(game)
  const isFav = (id: string) => favoriteTeamId === id
  const favoriteInGame = isFav(game.home.team.id) || isFav(game.away.team.id)

  const footer: string[] = []
  if (game.state === 'pre') {
    if (game.broadcasts.length) footer.push(game.broadcasts.join(', '))
    if (game.odds?.details) footer.push(game.odds.overUnder ? `${game.odds.details} · O/U ${game.odds.overUnder}` : game.odds.details)
  } else if (game.state === 'in' && game.situation?.downDistance) {
    footer.push(game.situation.downDistance)
  } else if (game.state === 'post' && game.headline) {
    footer.push(game.headline)
  }

  return (
    <Link
      to={`/game/${game.id}`}
      className={clsx(
        'card group block overflow-hidden transition-colors hover:border-line-strong',
        favoriteInGame && 'ring-1 ring-accent/40',
      )}
      aria-label={`${game.away.team.displayName} at ${game.home.team.displayName}, ${status.primary}`}
    >
      {game.note && (
        <div className="border-b border-line bg-surface-2 px-4 py-1.5 text-[11px] font-semibold tracking-wide text-ink-2 uppercase">
          {game.note}
        </div>
      )}
      <div className="flex items-stretch">
        <div className="flex-1 space-y-2.5 p-3.5 pr-3">
          <TeamRow competitor={game.away} game={game} favorite={isFav(game.away.team.id)} />
          <TeamRow competitor={game.home} game={game} favorite={isFav(game.home.team.id)} />
        </div>
        <div className="flex w-[6.5rem] shrink-0 flex-col items-center justify-center gap-1 border-l border-line px-2 text-center whitespace-nowrap">
          {status.live && <LiveBadge />}
          <span className={clsx('text-sm font-semibold tabular', status.final ? 'text-ink-2' : 'text-ink')}>{status.primary}</span>
          {status.secondary && <span className="text-[11px] text-ink-3">{status.secondary}</span>}
        </div>
      </div>
      {footer.length > 0 && (
        <div
          className={clsx(
            'truncate border-t border-line px-3.5 py-2 text-xs',
            game.state === 'in' && game.situation?.isRedZone ? 'font-medium text-critical' : 'text-ink-2',
          )}
        >
          {footer.join(' · ')}
        </div>
      )}
    </Link>
  )
}

export function GameCardSkeleton() {
  return (
    <div className="card flex items-center gap-3 p-3.5" aria-hidden="true">
      <div className="flex-1 space-y-3">
        <div className="flex items-center gap-3">
          <div className="skeleton h-[30px] w-[30px] rounded-full" />
          <div className="skeleton h-4 w-32" />
        </div>
        <div className="flex items-center gap-3">
          <div className="skeleton h-[30px] w-[30px] rounded-full" />
          <div className="skeleton h-4 w-28" />
        </div>
      </div>
      <div className="skeleton h-8 w-14" />
    </div>
  )
}
