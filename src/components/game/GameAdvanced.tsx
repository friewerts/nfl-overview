import clsx from 'clsx'
import { useGameAdvancedStats } from '../../api/queries'
import { useNow } from '../../hooks/useNow'
import type { Game, GameAdvancedStats } from '../../api/types'
import { gameAdvanced, gameMetricRows, type AdvancedGroup } from '../../lib/advancedStats'
import { AdvancedGlossary, GameAdvancedSources } from '../AdvancedStatsInfo'
import { TeamLogo } from '../TeamLogo'
import { SectionTitle } from '../ui'

const GROUP_TITLES: Record<AdvancedGroup, string> = { efficiency: 'Effizienz', tendency: 'Spielweise' }

/** Bis wie lange nach dem Anpfiff ein fehlendes Spiel als „kommt noch“ gilt */
const PENDING_DAYS = 4

/**
 * Advanced Stats eines Spiels (EPA, Success Rate & Co.) aus den täglich berechneten
 * nflverse-Daten. Während des Spiels und bis die Daten da sind: ein Hinweis.
 */
export function GameAdvanced({ game }: { game: Game }) {
  const { data } = useGameAdvancedStats()
  const now = useNow(60_000)
  const stats = gameAdvanced(data, game)

  if (!stats) {
    const recent = now - new Date(game.date).getTime() < PENDING_DAYS * 86_400_000
    if (!data || data.season !== game.season || !recent) return null
    return (
      <p className="card px-4 py-3 text-sm text-ink-2">
        EPA, Success Rate &amp; Co. gibt es nach dem Spiel – sie erscheinen spätestens am nächsten Tag.
      </p>
    )
  }
  return <GameAdvancedCard game={game} stats={stats} />
}

function GameAdvancedCard({ game, stats }: { game: Game; stats: GameAdvancedStats }) {
  const groups = (['efficiency', 'tendency'] as const)
    .map((group) => ({ group, rows: gameMetricRows(stats, group) }))
    .filter((g) => g.rows.length > 0)
  const keys = groups.flatMap((g) => g.rows.map((r) => r.metric.key))

  return (
    <section className="space-y-3">
      <SectionTitle>Advanced Stats</SectionTitle>
      <div className="card p-4">
        <div className="mb-1 flex items-center justify-between text-sm font-semibold">
          <span className="flex items-center gap-2">
            <TeamLogo team={game.away.team} size={22} /> {game.away.team.abbr}
          </span>
          <span className="flex items-center gap-2">
            {game.home.team.abbr} <TeamLogo team={game.home.team} size={22} />
          </span>
        </div>
        {groups.map(({ group, rows }) => (
          <div key={group} className="mt-3">
            <h3 className="mb-2 text-center text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{GROUP_TITLES[group]}</h3>
            <dl className="space-y-2">
              {rows.map((row) => (
                <div key={row.metric.key} className="flex items-center justify-between gap-3 text-sm">
                  <Value text={row.away} better={row.better === 'away'} />
                  <dt className="flex-1 text-center text-xs text-ink-2">{row.label}</dt>
                  <Value text={row.home} better={row.better === 'home'} align="right" />
                  <dd className="sr-only">
                    {game.away.team.abbr} {row.away}, {game.home.team.abbr} {row.home}
                    {row.better && ` – besser: ${row.better === 'away' ? game.away.team.abbr : game.home.team.abbr}`}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        <div className="mt-4 space-y-1 border-t border-line pt-3 text-xs text-ink-3">
          <p>Werte der jeweiligen Offense, die Blitz-Quote gehört zur Defense. Grün: der bessere Wert – die Spielweise ist keine Wertung.</p>
          <GameAdvancedSources stats={stats} />
        </div>
      </div>
      <AdvancedGlossary groups={groups.map((g) => g.group)} keys={keys} notes={false} />
    </section>
  )
}

function Value({ text, better, align = 'left' }: { text: string; better: boolean; align?: 'left' | 'right' }) {
  return (
    <span className={clsx('flex w-20 shrink-0', align === 'right' && 'justify-end')}>
      <span className={clsx('rounded-full px-2 py-0.5 font-semibold tabular', better && 'bg-good-soft text-good')}>{text}</span>
    </span>
  )
}
