import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useGameSummary } from '../api/queries'
import { GameFantasy } from '../components/game/GameFantasy'
import { Drives, GameInfo, GameLeaders, Injuries, PlayerStats, ScoringPlays, TeamStatsComparison } from '../components/game/GameDetails'
import { GameHero } from '../components/game/GameHero'
import { LiveSituation } from '../components/game/LiveSituation'
import { WinProbabilityChart } from '../components/game/WinProbabilityChart'
import { ChevronLeftIcon } from '../components/icons'
import { RefreshButton } from '../components/RefreshButton'
import { ErrorState, SectionTitle, Skeleton, Tabs } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

type Tab = 'overview' | 'team' | 'players' | 'drives' | 'fantasy'

export default function GamePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data, error, isPending, isFetching, dataUpdatedAt, refetch } = useGameSummary(id)
  const [tab, setTab] = useState<Tab>('overview')
  const game = data?.game
  useDocumentTitle(game ? `${game.away.team.abbr} @ ${game.home.team.abbr}` : 'Spiel')

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={back}
          className="-ml-2 inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
        >
          <ChevronLeftIcon size={18} /> Zurück
        </button>
        {data && (
          <RefreshButton
            updatedAt={dataUpdatedAt}
            fetching={isFetching}
            onRefresh={() => void refetch()}
            live={game?.state === 'in'}
          />
        )}
      </div>

      {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}
      {isPending && (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      )}

      {data && game && (
        <>
          <GameHero game={game} />
          <LiveSituation game={game} />

          {game.state === 'pre' ? (
            <div className="space-y-6">
              <GameInfo summary={data} />
              <GameLeaders summary={data} />
              <Injuries summary={data} />
            </div>
          ) : (
            <>
              <Tabs<Tab>
                label="Spieldetails"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'overview', label: 'Übersicht' },
                  { value: 'team', label: 'Team-Stats' },
                  { value: 'players', label: 'Spieler' },
                  { value: 'drives', label: 'Drives' },
                  { value: 'fantasy', label: 'Fantasy' },
                ]}
              />
              <div role="tabpanel">
                {tab === 'overview' && (
                  <div className="space-y-6">
                    {data.winProbability.length > 1 && (
                      <WinProbabilityChart
                        points={data.winProbability}
                        home={game.home.team}
                        away={game.away.team}
                        live={game.state === 'in'}
                      />
                    )}
                    {data.lastPlays.length > 0 && (
                      <section>
                        <SectionTitle>Letzte Spielzüge</SectionTitle>
                        <ul className="card divide-y divide-line text-sm">
                          {data.lastPlays.map((p, i) => (
                            <li key={i} className="px-4 py-2.5">
                              {p}
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                    <section>
                      <SectionTitle>Scoring</SectionTitle>
                      <ScoringPlays plays={data.scoringPlays} game={game} />
                    </section>
                    <GameLeaders summary={data} />
                    <GameInfo summary={data} />
                  </div>
                )}
                {tab === 'team' && <TeamStatsComparison summary={data} />}
                {tab === 'players' && <PlayerStats summary={data} />}
                {tab === 'drives' && <Drives drives={data.drives} game={game} />}
                {tab === 'fantasy' && <GameFantasy game={game} />}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}
