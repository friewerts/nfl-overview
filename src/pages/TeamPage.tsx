import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAdvancedStats, useNews, useStandings, useTeamRoster, useTeamSchedule, useTeamStats } from '../api/queries'
import type { AdvancedSeasonStats, RosterPlayer, ScheduleGame, TeamStatLine } from '../api/types'
import type { TeamStatKey } from '../api/normalize'
import { AdvancedGlossary, AdvancedStatsSource, FtnSource } from '../components/AdvancedStatsInfo'
import { SearchIcon, StarIcon } from '../components/icons'
import { NewsList } from '../components/NewsList'
import { Headshot, TeamLogo } from '../components/TeamLogo'
import { EmptyState, ErrorState, InjuryBadge, RankBadge, Skeleton, SkeletonList, TabPanel, Tabs } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useHistoryState } from '../hooks/useHistoryState'
import {
  advancedRank,
  advancedSeason,
  directionFor,
  formatAdvanced,
  hasFtn,
  metricsFor,
  type AdvancedGroup,
  type AdvancedSide,
} from '../lib/advancedStats'
import { formatShortDay, formatTime, localizeNumber, metricHeight, metricWeight } from '../lib/format'
import { rankAmong, type Direction } from '../lib/ranking'
import { groupRosterByPosition, positionGroupKey } from '../lib/roster'
import { updateSettings, useSettings } from '../lib/settings'
import { teamByAbbr, type TeamMeta } from '../lib/teams'
import NotFoundPage from './NotFoundPage'

type Tab = 'schedule' | 'roster' | 'stats' | 'news'

/* ------------------------------------------------------------------ */
/* Spielplan                                                            */
/* ------------------------------------------------------------------ */

function ScheduleRow({ game }: { game: ScheduleGame }) {
  const resultColor = game.result === 'W' ? 'text-good' : game.result === 'L' ? 'text-critical' : 'text-ink-2'
  return (
    <Link to={`/game/${game.id}`} className="tap-row flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
      <div className="w-14 shrink-0 text-xs text-ink-3">
        <div className="font-semibold text-ink-2">{game.seasonType === 3 ? (game.weekLabel ?? 'Playoffs') : `W${game.week ?? ''}`}</div>
        <div>{formatShortDay(game.date)}</div>
      </div>
      <span className="w-5 shrink-0 text-center text-xs text-ink-3">{game.isHome ? 'vs' : '@'}</span>
      <TeamLogo team={game.opponent} size={28} />
      <span className="min-w-0 flex-1 truncate font-medium">
        <span className="sm:hidden">{game.opponent.shortName}</span>
        <span className="hidden sm:inline">{game.opponent.displayName}</span>
      </span>
      <div className="shrink-0 text-right text-sm tabular">
        {game.state === 'post' && game.teamScore !== null ? (
          <span>
            <b className={clsx('mr-1.5', resultColor)}>{game.result === 'W' ? 'S' : game.result === 'L' ? 'N' : 'U'}</b>
            {game.teamScore}–{game.opponentScore}
          </span>
        ) : game.state === 'in' ? (
          <span className="font-semibold text-critical">Live {game.teamScore ?? ''}–{game.opponentScore ?? ''}</span>
        ) : (
          <span className="text-ink-2">{game.timeValid ? formatTime(game.date) : 'TBD'}</span>
        )}
      </div>
    </Link>
  )
}

function ScheduleTab({ team, season }: { team: TeamMeta; season?: number }) {
  const regular = useTeamSchedule(team.id, season, 2)
  const allPlayed = Boolean(regular.data?.games.length) && regular.data!.games.every((g) => g.state === 'post')
  const post = useTeamSchedule(allPlayed ? team.id : undefined, season, 3)

  if (regular.error && !regular.data) return <ErrorState error={regular.error} onRetry={() => void regular.refetch()} />
  if (regular.isPending) return <SkeletonList rows={6} />
  const games = regular.data?.games ?? []
  const byeWeek = regular.data?.byeWeek
  const postGames = post.data?.games ?? []
  const record = games.reduce(
    (acc, g) => {
      if (g.result === 'W') acc.w++
      else if (g.result === 'L') acc.l++
      else if (g.result === 'T') acc.t++
      return acc
    },
    { w: 0, l: 0, t: 0 },
  )

  return (
    <div className="space-y-4">
      <div className="card divide-y divide-line overflow-hidden">
        {games.map((g, i) => {
          const showBye = byeWeek !== undefined && g.week !== undefined && g.week > byeWeek && (games[i - 1]?.week ?? 0) < byeWeek
          return (
            <div key={g.id}>
              {showBye && (
                <div className="flex items-center gap-3 bg-surface-2 px-4 py-2 text-xs text-ink-3">
                  <span className="w-14 font-semibold">W{byeWeek}</span>
                  Spielfrei (Bye Week)
                </div>
              )}
              <ScheduleRow game={g} />
            </div>
          )
        })}
      </div>
      {postGames.length > 0 && (
        <div>
          <h3 className="mb-2 px-1 text-sm font-semibold tracking-wide text-ink-2 uppercase">Playoffs</h3>
          <div className="card divide-y divide-line overflow-hidden">
            {postGames.map((g) => (
              <ScheduleRow key={g.id} game={g} />
            ))}
          </div>
        </div>
      )}
      <p className="px-1 text-xs text-ink-3">
        Bilanz Regular Season: {record.w} Siege, {record.l} Niederlagen{record.t ? `, ${record.t} Unentschieden` : ''} · Zeiten in deiner Zeitzone
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Kader                                                                */
/* ------------------------------------------------------------------ */

function RosterTab({ team }: { team: TeamMeta }) {
  const { data, error, isPending, refetch } = useTeamRoster(team.id)
  const [query, setQuery] = useState('')
  const byPosition = useMemo(() => groupRosterByPosition(data?.groups ?? []), [data])
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isPending) return <SkeletonList rows={6} />
  const q = query.trim().toLowerCase()
  const matches = (p: RosterPlayer) =>
    p.name.toLowerCase().includes(q) || p.position.toLowerCase() === q || positionGroupKey(p.position).toLowerCase() === q || p.jersey === q
  const groups = byPosition
    .map((g) => ({ ...g, players: q ? g.players.filter(matches) : g.players }))
    .filter((g) => g.players.length > 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="relative block w-full max-w-xs">
          <span className="sr-only">Spieler suchen</span>
          <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, Position oder Nummer"
            className="w-full rounded-full border border-line bg-surface py-2 pr-3 pl-9 text-sm outline-none placeholder:text-ink-3 focus:border-accent"
          />
        </label>
        {data?.coach && <p className="text-sm text-ink-2">Head Coach: {data.coach}</p>}
      </div>
      {groups.length === 0 && <EmptyState title="Keine Spieler gefunden" />}
      {groups.map((g) => (
        <section key={g.key} className="card overflow-hidden">
          <h3 className="border-b border-line bg-surface-2 px-4 py-2 text-xs font-semibold tracking-wide text-ink-2 uppercase">
            {g.label} <span className="font-normal text-ink-3">· {g.players.length}</span>
          </h3>
          <ul className="divide-y divide-line">
            {g.players.map((p) => (
              <li key={p.id}>
                <Link to={`/players/${p.id}`} className="tap-row flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2">
                  <span className="w-7 shrink-0 text-right text-sm font-semibold text-ink-3 tabular">{p.jersey ?? '–'}</span>
                  <Headshot src={p.headshot} name={p.name} size={36} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      <span className="truncate">{p.name}</span>
                      <InjuryBadge status={p.injury} />
                    </div>
                    <div className="truncate text-xs text-ink-3">
                      {[p.position, p.age ? `${p.age} J.` : undefined, metricHeight(p.height), metricWeight(p.weight), p.college].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <span className="hidden shrink-0 text-xs text-ink-3 sm:block">
                    {p.experience === 0 ? 'Rookie' : p.experience ? `${p.experience}. Jahr` : ''}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Statistik                                                            */
/* ------------------------------------------------------------------ */

interface TeamStatDef {
  label: string
  side: 'own' | 'opp'
  stat: TeamStatKey
  higherIsBetter: boolean
}

const TEAM_STAT_GROUPS: { title: string; stats: TeamStatDef[] }[] = [
  {
    title: 'Offense',
    stats: [
      { label: 'Punkte pro Spiel', side: 'own', stat: 'passing.totalPointsPerGame', higherIsBetter: true },
      { label: 'Yards pro Spiel', side: 'own', stat: 'passing.netYardsPerGame', higherIsBetter: true },
      { label: 'Passing Yards pro Spiel', side: 'own', stat: 'passing.netPassingYardsPerGame', higherIsBetter: true },
      { label: 'Rushing Yards pro Spiel', side: 'own', stat: 'rushing.rushingYardsPerGame', higherIsBetter: true },
      { label: 'Passer Rating', side: 'own', stat: 'passing.QBRating', higherIsBetter: true },
      { label: '3rd-Down-Quote', side: 'own', stat: 'miscellaneous.thirdDownConvPct', higherIsBetter: true },
      { label: 'Kassierte Sacks', side: 'own', stat: 'passing.sacks', higherIsBetter: false },
    ],
  },
  {
    title: 'Defense',
    stats: [
      { label: 'Zugelassene Punkte pro Spiel', side: 'opp', stat: 'passing.totalPointsPerGame', higherIsBetter: false },
      { label: 'Zugelassene Yards pro Spiel', side: 'opp', stat: 'passing.netYardsPerGame', higherIsBetter: false },
      { label: 'Zugelassene Passing Yards', side: 'opp', stat: 'passing.netPassingYardsPerGame', higherIsBetter: false },
      { label: 'Zugelassene Rushing Yards', side: 'opp', stat: 'rushing.rushingYardsPerGame', higherIsBetter: false },
      { label: 'Sacks', side: 'opp', stat: 'passing.sacks', higherIsBetter: true },
      { label: 'Takeaways', side: 'own', stat: 'miscellaneous.totalTakeaways', higherIsBetter: true },
    ],
  },
  {
    title: 'Sonstiges',
    stats: [
      { label: 'Turnover-Differenz', side: 'own', stat: 'miscellaneous.turnOverDifferential', higherIsBetter: true },
      { label: 'Field-Goal-Quote', side: 'own', stat: 'kicking.fieldGoalPct', higherIsBetter: true },
      { label: 'Strafen-Yards', side: 'own', stat: 'miscellaneous.totalPenaltyYards', higherIsBetter: false },
    ],
  },
]

function rankOf(all: TeamStatLine[], teamId: string, def: TeamStatDef): number | undefined {
  const value = (line: TeamStatLine) => (def.side === 'own' ? line.own : line.opp)[def.stat]?.value
  const mine = all.find((l) => l.teamId === teamId)
  return rankAmong(all.map(value), mine && value(mine), def.higherIsBetter)
}

function StatRow({ label, value, rank, total, direction, hint }: { label: string; value: string; rank?: number; total: number; direction?: Direction; hint?: string }) {
  return (
    <div className="flex items-center gap-3 py-2 text-sm">
      <dt className="flex-1 text-ink-2" title={hint}>
        {label}
      </dt>
      <dd className="font-semibold tabular">{value}</dd>
      {rank !== undefined ? <RankBadge rank={rank} total={total} direction={direction} /> : <span className="w-12 shrink-0" aria-hidden="true" />}
    </div>
  )
}

function AdvancedCard({
  title,
  side,
  group,
  teamId,
  stats,
}: {
  title: string
  side: AdvancedSide
  group: AdvancedGroup
  teamId: string
  stats: AdvancedSeasonStats
}) {
  const mine = stats.teams.find((t) => t.teamId === teamId)
  if (!mine) return null
  const ftn = hasFtn(stats)
  const metrics = metricsFor(side, group, { ftn })
  return (
    <section className="card p-4">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {metrics.length > 0 && (
        <dl className="divide-y divide-line">
          {metrics.map((m) => (
            <StatRow
              key={m.key}
              label={m.label}
              hint={m.description}
              value={formatAdvanced(m, mine[side][m.key])}
              rank={advancedRank(stats.teams, teamId, m, side)}
              total={stats.teams.length}
              direction={directionFor(m, side)}
            />
          ))}
        </dl>
      )}
      {group === 'tendency' && !ftn && (
        <p className="py-2 text-xs text-ink-3">
          {side === 'off' ? 'Play Action, Motion & Co.' : 'Blitz-Quote & Co.'} folgen, sobald das FTN-Charting für diese Saison vorliegt.
        </p>
      )}
    </section>
  )
}

function StatsTab({ team }: { team: TeamMeta }) {
  const { data, error, isPending, refetch } = useTeamStats(2)
  // Ergänzung – fehlt sie (Fehler, andere Saison), bleibt es bei den ESPN-Werten
  const advanced = useAdvancedStats()
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isPending || advanced.isPending) return <Skeleton className="h-96 rounded-2xl" />
  const line = data?.teams.find((t) => t.teamId === team.id)
  if (!data || !line) return <EmptyState title="Keine Statistiken verfügbar" />
  const advancedRegular = advancedSeason(advanced.data, 2, data.season)
  const advancedStats = advancedRegular?.teams.some((t) => t.teamId === team.id) ? advancedRegular : undefined
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {advancedStats && (
        <>
          <AdvancedCard title="Offense · Effizienz" side="off" group="efficiency" teamId={team.id} stats={advancedStats} />
          <AdvancedCard title="Defense · Effizienz" side="def" group="efficiency" teamId={team.id} stats={advancedStats} />
          <AdvancedCard title="Offense · Tendenzen" side="off" group="tendency" teamId={team.id} stats={advancedStats} />
          <AdvancedCard title="Defense · Tendenzen" side="def" group="tendency" teamId={team.id} stats={advancedStats} />
        </>
      )}
      {TEAM_STAT_GROUPS.map((group) => (
        <section key={group.title} className="card p-4">
          <h3 className="mb-2 text-sm font-semibold">{group.title}</h3>
          <dl className="divide-y divide-line">
            {group.stats.map((def) => {
              const stat = (def.side === 'own' ? line.own : line.opp)[def.stat]
              return (
                <StatRow
                  key={def.label}
                  label={def.label}
                  value={stat ? localizeNumber(stat.display) : '–'}
                  rank={rankOf(data.teams, team.id, def)}
                  total={data.teams.length}
                  direction={def.higherIsBetter}
                />
              )
            })}
          </dl>
        </section>
      ))}
      <div className="space-y-1 px-1 text-xs text-ink-3 md:col-span-2">
        <p>Ränge: Platz unter allen 32 Teams (grün = Top 8, rot = Bottom 8) · Regular Season · {line.gamesPlayed} Spiele</p>
        {advancedStats && (
          <p>
            Effizienz und Tendenzen: <AdvancedStatsSource stats={advancedStats} />
          </p>
        )}
        {advancedStats && hasFtn(advancedStats) && (
          <p>
            <FtnSource stats={advancedStats} /> · Quoten bei den Tendenzen ohne Wertung (1. = höchster Wert)
          </p>
        )}
      </div>
      {advancedStats && <AdvancedGlossary groups={['efficiency', 'tendency']} ftn={hasFtn(advancedStats)} className="md:col-span-2" />}
    </div>
  )
}

function NewsTab({ team }: { team: TeamMeta }) {
  const { data, error, isPending, refetch } = useNews(team.id, 12)
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isPending) return <SkeletonList rows={4} />
  if (!data?.length) return <EmptyState title="Keine News gefunden" />
  return <NewsList articles={data} />
}

/* ------------------------------------------------------------------ */
/* Seite                                                                */
/* ------------------------------------------------------------------ */

export default function TeamPage() {
  const { abbr } = useParams()
  const team = teamByAbbr(abbr)
  const { data: standings } = useStandings()
  const { favoriteTeamId } = useSettings()
  const [tab, setTab] = useHistoryState<Tab>('tab', 'schedule')
  useDocumentTitle(team?.displayName)

  const entry = team ? standings?.byTeamId[team.id] : undefined
  const schedule = useTeamSchedule(team?.id, undefined, 2)
  const nextGame = useMemo(() => schedule.data?.games.find((g) => g.state !== 'post'), [schedule.data])

  if (!team) return <NotFoundPage />
  const isFavorite = favoriteTeamId === team.id

  return (
    <div className="space-y-5">
      <section
        className="card relative overflow-hidden p-5 sm:p-7"
        style={{ background: `linear-gradient(120deg, ${team.color} 0%, color-mix(in srgb, ${team.color} 55%, #05070a) 100%)` }}
      >
        <div className="relative flex items-center gap-4 text-white sm:gap-6">
          <div className="rounded-2xl bg-white/12 p-2.5 backdrop-blur-sm">
            <TeamLogo team={{ ...team, logoDark: team.logoDark }} size={72} className="h-14 w-14 sm:h-20 sm:w-20" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm text-white/75">{team.location}</div>
            <h1 data-large-title className="truncate text-2xl font-bold tracking-tight sm:text-4xl">
              {team.name}
            </h1>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-white/85">
              {entry && <span className="font-semibold tabular">{entry.record}</span>}
              {entry && (
                <span>
                  {entry.divisionRank}. {team.conference} {team.division}
                </span>
              )}
              {entry?.seed && <span>Seed {entry.seed}</span>}
              {entry?.streak && entry.streak !== '–' && <span>Serie {entry.streak}</span>}
            </div>
          </div>
          <button
            type="button"
            onClick={() => updateSettings({ favoriteTeamId: isFavorite ? null : team.id })}
            aria-pressed={isFavorite}
            className="tap inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/25"
          >
            <StarIcon size={15} filled={isFavorite} />
            <span className="hidden sm:inline">{isFavorite ? 'Lieblingsteam' : 'Als Lieblingsteam'}</span>
          </button>
        </div>
      </section>

      {nextGame && (
        <Link to={`/game/${nextGame.id}`} className="card tap flex items-center gap-3 p-4 hover:border-line-strong">
          <div className="shrink-0 text-xs font-semibold tracking-wide text-ink-3 uppercase">{nextGame.state === 'in' ? 'Live' : 'Nächstes'}</div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="text-sm text-ink-3">{nextGame.isHome ? 'vs' : '@'}</span>
            <TeamLogo team={nextGame.opponent} size={26} />
            <span className="truncate font-semibold">
              <span className="sm:hidden">{nextGame.opponent.shortName}</span>
              <span className="hidden sm:inline">{nextGame.opponent.displayName}</span>
            </span>
          </div>
          <div className="shrink-0 text-right text-sm">
            <div className="font-semibold tabular">{nextGame.timeValid ? formatTime(nextGame.date) : 'TBD'}</div>
            <div className="text-xs text-ink-3">{formatShortDay(nextGame.date)}</div>
          </div>
        </Link>
      )}

      <Tabs<Tab>
        label="Team-Bereiche"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'schedule', label: 'Spielplan' },
          { value: 'roster', label: 'Kader' },
          { value: 'stats', label: 'Statistik' },
          { value: 'news', label: 'News' },
        ]}
      />
      <TabPanel tabKey={tab}>
        {tab === 'schedule' && <ScheduleTab team={team} />}
        {tab === 'roster' && <RosterTab team={team} />}
        {tab === 'stats' && <StatsTab team={team} />}
        {tab === 'news' && <NewsTab team={team} />}
      </TabPanel>
    </div>
  )
}
