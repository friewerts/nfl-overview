import { Link } from 'react-router'
import { useGamePlayerStats } from '../../api/queries'
import type { Game, GamePlayerBase, GameSummary, TeamInfo } from '../../api/types'
import { useGameAdvanced } from '../../hooks/useGameAdvanced'
import { useHistoryState } from '../../hooks/useHistoryState'
import { categoryView, PLAYER_CATEGORIES, type PlayerColumn } from '../../lib/gamePlayerStats'
import { GamePlayerSources, PlayerGlossary } from '../AdvancedStatsInfo'
import { TeamLogo } from '../TeamLogo'
import { ErrorState, ScrollX, SegmentedControl, Skeleton } from '../ui'
import { AdvancedPending } from './GameAdvanced'
import { PlayerStats } from './GameDetails'

type PlayerView = 'box' | 'advanced'

/**
 * Tab „Spieler“: der Boxscore von ESPN und – sobald es die nflverse-Werte zum Spiel gibt
 * oder sie noch kommen – umschaltbar die Advanced Stats pro Spieler.
 */
export function GamePlayers({ summary }: { summary: GameSummary }) {
  const { game } = summary
  const { key, season, pending } = useGameAdvanced(game)
  const [view, setView] = useHistoryState<PlayerView>('players', 'box')
  if (!key && !pending) return <PlayerStats summary={summary} />
  return (
    <div className="space-y-4">
      <SegmentedControl<PlayerView>
        label="Spielerwerte"
        value={view}
        onChange={setView}
        options={[
          { value: 'box', label: 'Box Score' },
          { value: 'advanced', label: 'Advanced', hint: 'EPA, Success Rate & Co. pro Spieler' },
        ]}
      />
      {view === 'box' ? (
        <PlayerStats summary={summary} />
      ) : key && season !== undefined ? (
        <GamePlayersAdvanced game={game} season={season} statsKey={key} />
      ) : (
        <AdvancedPending />
      )}
    </div>
  )
}

function GamePlayersAdvanced({ game, season, statsKey }: { game: Game; season: number; statsKey: string }) {
  const { data, error, isPending, refetch } = useGamePlayerStats(season, statsKey)
  if (isPending) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    )
  }
  if (!data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const categories = PLAYER_CATEGORIES.map((category) => categoryView(category, data)).filter((c) => c !== undefined)
  const sides = [
    { team: game.away.team, players: data.away },
    { team: game.home.team, players: data.home },
  ]
  return (
    <div className="space-y-4">
      {categories.map((category) => (
        <section key={category.key} className="card p-4">
          <h3 className="mb-1 text-sm font-semibold">{category.title}</h3>
          <CategoryTable
            caption={category.title}
            columns={category.columns}
            groups={sides.map(({ team, players }) => ({ team, rows: players[category.key] })).filter((g) => g.rows.length > 0)}
          />
          {category.note && <p className="mt-3 text-xs text-ink-3">{category.note}</p>}
        </section>
      ))}
      <div className="px-1 text-xs text-ink-3">
        <GamePlayerSources stats={data} />
      </div>
      <PlayerGlossary categories={categories} />
    </div>
  )
}

/** Eine Kategorie mit beiden Teams in einer Tabelle – so stehen die Spalten untereinander */
function CategoryTable<T extends GamePlayerBase>({
  caption,
  columns,
  groups,
}: {
  caption: string
  columns: PlayerColumn<T>[]
  groups: { team: TeamInfo; rows: T[] }[]
}) {
  return (
    <ScrollX>
      <table className="w-full text-sm tabular">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-[11px] text-ink-3">
            <th scope="col" className="sticky-edge sticky left-0 bg-surface py-1.5 pr-2 text-left font-medium">
              <span className="sr-only">Spieler</span>
            </th>
            {columns.map((c) => (
              <th key={c.key} scope="col" title={c.label} className="px-1.5 py-1.5 text-right font-medium whitespace-nowrap">
                {c.short}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map(({ team, rows }) => (
          <tbody key={team.id}>
            <tr>
              <th scope="rowgroup" colSpan={columns.length + 1} className="pt-3 pb-1.5 text-left text-xs font-semibold text-ink-2">
                {/* Bleibt beim seitlichen Wischen links stehen */}
                <span className="sticky left-0 inline-flex items-center gap-1.5">
                  <TeamLogo team={team} size={16} /> {team.abbr}
                </span>
              </th>
            </tr>
            {rows.map((row, i) => (
              <tr key={row.id ?? `${row.name}-${i}`} className="border-t border-line">
                {/* Kürzen im inneren Span: overflow:hidden an der Zelle würde die .sticky-edge-Kante abschneiden */}
                <th scope="row" className="sticky-edge sticky left-0 bg-surface py-1.5 pr-2 text-left font-medium">
                  <span className="block max-w-[10rem] truncate">
                    {row.id ? (
                      <Link to={`/players/${row.id}`} className="hover:underline">
                        {row.name}
                      </Link>
                    ) : (
                      row.name
                    )}
                  </span>
                </th>
                {columns.map((c) => (
                  <td key={c.key} className="px-1.5 py-1.5 text-right whitespace-nowrap text-ink-2">
                    {c.format(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </ScrollX>
  )
}
