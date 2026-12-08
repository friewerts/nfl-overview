import clsx from 'clsx'
import type { Game } from '../../api/types'
import { ballPosition } from '../../lib/game'

export function LiveSituation({ game }: { game: Game }) {
  const s = game.situation
  if (game.state !== 'in' || !s) return null
  const position = ballPosition(game)
  const offenseIsAway = s.possessionTeamId === game.away.team.id
  const offense = offenseIsAway ? game.away.team : s.possessionTeamId === game.home.team.id ? game.home.team : undefined

  return (
    <section className="card p-4" aria-label="Aktuelle Spielsituation">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-lg font-semibold">
          {s.downDistance ?? s.shortDownDistance ?? 'Laufendes Spiel'}
        </div>
        {offense && (
          <div className={clsx('text-sm font-medium', s.isRedZone ? 'text-critical' : 'text-ink-2')}>
            {offense.shortName} am Ball{s.isRedZone ? ' · Red Zone' : ''}
          </div>
        )}
      </div>

      {position !== undefined && (
        <div className="mt-4" aria-hidden="true">
          <div className="relative h-9 overflow-hidden rounded-lg bg-[#1f6f3f]">
            {/* Endzonen */}
            <div className="absolute inset-y-0 left-0 w-[8%]" style={{ background: game.away.team.color }} />
            <div className="absolute inset-y-0 right-0 w-[8%]" style={{ background: game.home.team.color }} />
            {/* 10-Yard-Linien */}
            {Array.from({ length: 9 }, (_, i) => (
              <div key={i} className="absolute inset-y-0 w-px bg-white/25" style={{ left: `${8 + ((i + 1) * 84) / 10}%` }} />
            ))}
            {/* Ball */}
            <div
              className="absolute top-1/2 h-3.5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-white/70 bg-[#8b4a22] shadow"
              style={{ left: `${8 + (position * 84) / 100}%` }}
            />
            {/* Angriffsrichtung */}
            {offense && (
              <div
                className="absolute top-1/2 -translate-y-1/2 text-xs font-bold text-white/90"
                style={{ left: `calc(${8 + (position * 84) / 100}% ${offenseIsAway ? '+ 14px' : '- 26px'})` }}
              >
                {offenseIsAway ? '›››' : '‹‹‹'}
              </div>
            )}
          </div>
          <div className="mt-1 flex justify-between text-[10px] font-semibold text-ink-3">
            <span>{game.away.team.abbr}</span>
            <span>50</span>
            <span>{game.home.team.abbr}</span>
          </div>
        </div>
      )}

      {s.lastPlay && (
        <p className="mt-3 text-sm text-ink-2">
          <span className="font-medium text-ink">Letzter Spielzug: </span>
          {s.lastPlay}
        </p>
      )}
    </section>
  )
}
