import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useScoreboard } from '../api/queries'
import type { CalendarWeek, Game } from '../api/types'
import { GameCard, GameCardSkeleton } from '../components/GameCard'
import { RefreshButton } from '../components/RefreshButton'
import { TeamLogo } from '../components/TeamLogo'
import { EmptyState, ErrorState, PageHeader, SectionTitle } from '../components/ui'
import { WeekSelector } from '../components/WeekSelector'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { dayKey, formatRange, relativeDayLabel } from '../lib/format'
import { groupByDay, isFavoriteGame } from '../lib/game'
import { useSettings } from '../lib/settings'
import { teamPath } from '../lib/teams'
import { weekLabels } from '../api/normalize'

/** Die Kalenderwoche, in der wir uns laut Datum gerade befinden */
function currentCalendarWeek(calendar: CalendarWeek[], now = Date.now()): CalendarWeek | undefined {
  return calendar.find((w) => Date.parse(w.startDate) <= now && now < Date.parse(w.endDate))
}

function parseIntParam(value: string | null): number | undefined {
  if (!value) return undefined
  const n = Number.parseInt(value, 10)
  return Number.isFinite(n) ? n : undefined
}

export default function ScoresPage() {
  const [params, setParams] = useSearchParams()
  const requested = {
    season: parseIntParam(params.get('season')),
    seasonType: parseIntParam(params.get('type')),
    week: parseIntParam(params.get('week')),
  }
  const { data, error, isPending, isPlaceholderData, isFetching, dataUpdatedAt, refetch } = useScoreboard(requested)
  const { favoriteTeamId } = useSettings()
  useDocumentTitle('Spiele')

  const selected = data
    ? { seasonType: requested.seasonType ?? data.seasonType, week: requested.week ?? data.week }
    : undefined
  const currentEntry = data?.calendar.find((w) => w.seasonType === selected?.seasonType && w.week === selected?.week)
  const heading = selected ? (currentEntry?.label ?? weekLabels(selected.seasonType, selected.week).label) : 'Spiele'

  const { favoriteGame, groups, liveCount } = useMemo(() => {
    const games = data?.games ?? []
    const fav = games.find((g) => isFavoriteGame(g, favoriteTeamId))
    return {
      favoriteGame: fav,
      groups: groupByDay<Game>(games, dayKey),
      liveCount: games.filter((g) => g.state === 'in').length,
    }
  }, [data, favoriteTeamId])

  const selectWeek = (w: CalendarWeek) => {
    const next = new URLSearchParams()
    if (data?.season) next.set('season', String(data.season))
    next.set('type', String(w.seasonType))
    next.set('week', String(w.week))
    setParams(next, { preventScrollReset: true })
  }

  const showSkeleton = isPending || isPlaceholderData

  return (
    <div>
      <PageHeader
        title={heading}
        subtitle={
          data && currentEntry
            ? `Saison ${data.season} · ${formatRange(currentEntry.startDate, currentEntry.endDate)}${liveCount ? ` · ${liveCount} live` : ''}`
            : 'NFL-Spielplan und Ergebnisse'
        }
        actions={
          data && (
            <RefreshButton
              updatedAt={dataUpdatedAt}
              fetching={isFetching}
              onRefresh={() => void refetch()}
              live={liveCount > 0}
            />
          )
        }
      >
        {data && selected && data.calendar.length > 0 && (
          <WeekSelector
            calendar={data.calendar}
            selected={selected}
            current={currentCalendarWeek(data.calendar)}
            onSelect={selectWeek}
          />
        )}
      </PageHeader>

      {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}

      {showSkeleton && !error && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <GameCardSkeleton key={i} />
          ))}
        </div>
      )}

      {data && !showSkeleton && data.games.length === 0 && (
        <EmptyState title="Keine Spiele in dieser Woche">Wähle oben eine andere Woche aus.</EmptyState>
      )}

      {data && !showSkeleton && data.games.length > 0 && (
        <div className="space-y-6">
          {favoriteGame && (
            <section aria-label="Dein Team">
              <SectionTitle>Dein Team</SectionTitle>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                <GameCard game={favoriteGame} favoriteTeamId={favoriteTeamId} />
              </div>
            </section>
          )}

          {groups.map((group) => (
            <section key={group.key} aria-label={relativeDayLabel(group.date)}>
              <SectionTitle aside={`${group.items.length} ${group.items.length === 1 ? 'Spiel' : 'Spiele'}`}>
                {relativeDayLabel(group.date)}
              </SectionTitle>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {group.items.map((game) => (
                  <GameCard key={game.id} game={game} favoriteTeamId={favoriteTeamId} />
                ))}
              </div>
            </section>
          ))}

          {data.byeTeams.length > 0 && (
            <section aria-label="Spielfrei">
              <SectionTitle>Spielfrei</SectionTitle>
              <div className="card flex flex-wrap gap-2 p-3">
                {data.byeTeams.map((team) => (
                  <Link
                    key={team.id}
                    to={teamPath(team)}
                    className="tap flex items-center gap-2 rounded-full bg-surface-2 py-1 pr-3 pl-1 text-sm hover:bg-surface-3"
                  >
                    <TeamLogo team={team} size={22} />
                    {team.shortName}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  )
}
