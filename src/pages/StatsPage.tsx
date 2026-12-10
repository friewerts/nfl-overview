import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AdvancedStatsError } from '../api/nflverse'
import { useAdvancedStats, useLeaders, useTeamStats } from '../api/queries'
import type { TeamStatKey } from '../api/normalize'
import type { AdvancedTeamStats, LeaderCategory, TeamStatLine } from '../api/types'
import { AdvancedGlossary, AdvancedStatsSource, FtnSource } from '../components/AdvancedStatsInfo'
import { ChevronDownIcon, SparklesIcon } from '../components/icons'
import { Headshot, TeamLogo } from '../components/TeamLogo'
import { EmptyState, ErrorState, PageHeader, ScrollX, SegmentedControl, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useHistoryState } from '../hooks/useHistoryState'
import {
  advancedSeason,
  directionFor,
  formatAdvanced,
  hasFtn,
  metricsFor,
  type AdvancedGroup,
  type AdvancedMetric,
  type AdvancedSide,
} from '../lib/advancedStats'
import { localizeNumber } from '../lib/format'
import { compareValues, rankAmong, type Direction } from '../lib/ranking'
import { useSettings } from '../lib/settings'
import { teamById, teamPath } from '../lib/teams'

type View = 'leaders' | 'teams'

/* ------------------------------------------------------------------ */
/* Leader                                                               */
/* ------------------------------------------------------------------ */

const CATEGORY_ORDER = [
  'passingYards',
  'passingTouchdowns',
  'quarterbackRating',
  'rushingYards',
  'rushingTouchdowns',
  'receivingYards',
  'receptions',
  'receivingTouchdowns',
  'sacks',
  'totalTackles',
  'interceptions',
  'passesDefended',
  'totalPoints',
  'totalTouchdowns',
  'kickoffYards',
  'puntYards',
]

function LeaderCard({ category, favoriteTeamId }: { category: LeaderCategory; favoriteTeamId: string | null }) {
  const [expanded, setExpanded] = useState(false)
  const [first, ...rest] = category.leaders
  if (!first) return null
  const firstTeam = teamById(first.teamId)
  const list = expanded ? rest : rest.slice(0, 4)
  return (
    <section className="card flex flex-col p-4" aria-label={category.label}>
      <h2 className="text-sm font-semibold text-ink-2">{category.label}</h2>
      <Link to={`/players/${first.athleteId}`} className="tap mt-3 flex items-center gap-3 rounded-xl hover:opacity-90">
        <div className="relative">
          <Headshot src={first.headshot} name={first.name} size={56} />
          {firstTeam && <TeamLogo team={firstTeam} size={22} className="absolute -right-1 -bottom-1 rounded-full bg-surface p-0.5" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{first.name}</div>
          <div className="text-xs text-ink-3">
            {first.position} · {firstTeam?.abbr}
          </div>
        </div>
        <div className="text-2xl font-bold tracking-tight">{localizeNumber(first.displayValue)}</div>
      </Link>
      <ol className="mt-3 space-y-0.5 border-t border-line pt-2" start={2}>
        {list.map((l, i) => {
          const team = teamById(l.teamId)
          return (
            <li key={l.athleteId}>
              <Link
                to={`/players/${l.athleteId}`}
                className={clsx('tap-row flex items-center gap-2.5 rounded-lg px-1 py-1.5 text-sm hover:bg-surface-2', team?.id === favoriteTeamId && 'bg-accent-soft')}
              >
                <span className="w-4 text-right text-xs text-ink-3 tabular">{i + 2}</span>
                {team && <TeamLogo team={team} size={18} />}
                <span className="min-w-0 flex-1 truncate">{l.name}</span>
                <span className="font-semibold tabular">{localizeNumber(l.displayValue)}</span>
              </Link>
            </li>
          )
        })}
      </ol>
      {rest.length > 4 && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="tap-dim mt-2 inline-flex items-center gap-1 self-start rounded-full px-2 py-1 text-xs font-medium text-accent-ink hover:bg-accent-soft"
          aria-expanded={expanded}
        >
          {expanded ? 'Weniger' : `Top ${category.leaders.length} zeigen`}
          <ChevronDownIcon size={14} className={clsx('transition-transform', expanded && 'rotate-180')} />
        </button>
      )}
    </section>
  )
}

function LeadersView({ seasonType }: { seasonType: number }) {
  const { data, error, isPending, refetch } = useLeaders(seasonType)
  const { favoriteTeamId } = useSettings()
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-72 rounded-2xl" />
        ))}
      </div>
    )
  }
  const categories = [...(data?.categories ?? [])].sort(
    (a, b) => (CATEGORY_ORDER.indexOf(a.name) + 1 || 99) - (CATEGORY_ORDER.indexOf(b.name) + 1 || 99),
  )
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {categories.map((c) => (
        <LeaderCard key={c.name} category={c} favoriteTeamId={favoriteTeamId} />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Team-Statistiken                                                     */
/* ------------------------------------------------------------------ */

type Unit = 'offense' | 'defense'
type StatKind = 'basic' | 'advanced' | 'tendency'

const SIDE: Record<Unit, AdvancedSide> = { offense: 'off', defense: 'def' }
const GROUP: Record<Exclude<StatKind, 'basic'>, AdvancedGroup> = { advanced: 'efficiency', tendency: 'tendency' }

/** Spalte einer Team-Rangliste – unabhängig davon, woher die Werte kommen */
interface RankingColumn<Row> {
  key: string
  label: string
  title: string
  value: (row: Row) => number | undefined
  display: (row: Row) => string
  higherIsBetter: Direction
}

interface StatColumn {
  key: string
  label: string
  title: string
  side: 'own' | 'opp'
  stat: TeamStatKey
  higherIsBetter: boolean
}

const OFFENSE: StatColumn[] = [
  { key: 'ppg', label: 'PTS/G', title: 'Punkte pro Spiel', side: 'own', stat: 'passing.totalPointsPerGame', higherIsBetter: true },
  { key: 'ypg', label: 'YDS/G', title: 'Total Yards pro Spiel', side: 'own', stat: 'passing.netYardsPerGame', higherIsBetter: true },
  { key: 'pass', label: 'PASS/G', title: 'Passing Yards pro Spiel', side: 'own', stat: 'passing.netPassingYardsPerGame', higherIsBetter: true },
  { key: 'rush', label: 'RUSH/G', title: 'Rushing Yards pro Spiel', side: 'own', stat: 'rushing.rushingYardsPerGame', higherIsBetter: true },
  { key: 'third', label: '3RD %', title: '3rd-Down-Quote', side: 'own', stat: 'miscellaneous.thirdDownConvPct', higherIsBetter: true },
  { key: 'to', label: 'TO +/−', title: 'Turnover-Differenz', side: 'own', stat: 'miscellaneous.turnOverDifferential', higherIsBetter: true },
  { key: 'sacked', label: 'SACKED', title: 'Kassierte Sacks', side: 'own', stat: 'passing.sacks', higherIsBetter: false },
]

const DEFENSE: StatColumn[] = [
  { key: 'ppg', label: 'PTS/G', title: 'Zugelassene Punkte pro Spiel', side: 'opp', stat: 'passing.totalPointsPerGame', higherIsBetter: false },
  { key: 'ypg', label: 'YDS/G', title: 'Zugelassene Yards pro Spiel', side: 'opp', stat: 'passing.netYardsPerGame', higherIsBetter: false },
  { key: 'pass', label: 'PASS/G', title: 'Zugelassene Passing Yards pro Spiel', side: 'opp', stat: 'passing.netPassingYardsPerGame', higherIsBetter: false },
  { key: 'rush', label: 'RUSH/G', title: 'Zugelassene Rushing Yards pro Spiel', side: 'opp', stat: 'rushing.rushingYardsPerGame', higherIsBetter: false },
  { key: 'sacks', label: 'SACKS', title: 'Sacks der Defense', side: 'opp', stat: 'passing.sacks', higherIsBetter: true },
  { key: 'int', label: 'INT', title: 'Interceptions der Defense', side: 'own', stat: 'defensiveinterceptions.interceptions', higherIsBetter: true },
  { key: 'take', label: 'TAKE', title: 'Takeaways', side: 'own', stat: 'miscellaneous.totalTakeaways', higherIsBetter: true },
  { key: 'third', label: '3RD %', title: 'Zugelassene 3rd-Down-Quote', side: 'opp', stat: 'miscellaneous.thirdDownConvPct', higherIsBetter: false },
]

function basicColumn(col: StatColumn): RankingColumn<TeamStatLine> {
  const stat = (line: TeamStatLine) => (col.side === 'own' ? line.own : line.opp)[col.stat]
  return {
    key: col.key,
    label: col.label,
    title: col.title,
    value: (line) => stat(line)?.value,
    display: (line) => {
      const s = stat(line)
      return s ? localizeNumber(s.display) : '–'
    },
    higherIsBetter: col.higherIsBetter,
  }
}

function advancedColumn(metric: AdvancedMetric, side: AdvancedSide): RankingColumn<AdvancedTeamStats> {
  return {
    key: metric.key,
    label: metric.short,
    title: metric.label,
    value: (team) => team[side][metric.key],
    // Die Einheit steht schon im Spaltenkopf
    display: (team) => formatAdvanced(metric, team[side][metric.key], false),
    higherIsBetter: directionFor(metric, side),
  }
}

const BASIC_COLUMNS: Record<Unit, RankingColumn<TeamStatLine>[]> = {
  offense: OFFENSE.map(basicColumn),
  defense: DEFENSE.map(basicColumn),
}

/** Erste Spalte einer Ansicht – nach ihr wird beim Wechsel sortiert */
function firstColumn(kind: StatKind, unit: Unit): string {
  if (kind === 'basic') return BASIC_COLUMNS[unit][0]!.key
  return metricsFor(SIDE[unit], GROUP[kind], { ftn: true })[0]!.key
}

function RankingTable<Row extends { teamId: string }>({
  rows,
  columns,
  sortKey,
  onSort,
  caption,
}: {
  rows: Row[]
  columns: RankingColumn<Row>[]
  sortKey: string
  onSort: (key: string) => void
  caption: string
}) {
  const { favoriteTeamId } = useSettings()
  const sortCol = columns.find((c) => c.key === sortKey) ?? columns[0]!

  const sorted = useMemo(() => {
    const compare = compareValues(sortCol.higherIsBetter)
    const values = rows.map(sortCol.value)
    return rows
      .map((row, i) => ({ row, value: values[i], rank: rankAmong(values, values[i], sortCol.higherIsBetter) }))
      .sort((a, b) => compare(a.value, b.value))
  }, [rows, sortCol])

  return (
    <div className="card overflow-hidden">
      <ScrollX>
        <table className="w-full text-sm tabular">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-[11px] text-ink-3">
              {/* Rang + Team in einer fixierten Spalte – zwei sticky-Spalten mit festem Versatz überlappen sich */}
              <th scope="col" className="sticky-edge sticky left-0 z-10 bg-surface py-2.5 pr-3 pl-4 text-left font-medium">
                <span className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-right">#</span>
                  Team
                </span>
              </th>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className="px-1 py-1.5 text-right font-medium"
                  aria-sort={c.key === sortCol.key ? (c.higherIsBetter === false ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => onSort(c.key)}
                    title={c.title}
                    className={clsx('tap-dim rounded-md px-1.5 py-1 whitespace-nowrap', c.key === sortCol.key ? 'bg-accent-soft font-semibold text-accent-ink' : 'hover:text-ink')}
                  >
                    {c.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map(({ row, rank }) => {
              const team = teamById(row.teamId)
              if (!team) return null
              const fav = team.id === favoriteTeamId
              return (
                <tr key={row.teamId} className={clsx('border-b border-line last:border-0', fav && 'bg-accent-soft')}>
                  <th scope="row" className={clsx('sticky-edge sticky left-0 z-10 py-2 pr-3 pl-4 text-left font-medium', fav ? 'bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]' : 'bg-surface')}>
                    <div className="flex items-center gap-2">
                      <span className="w-5 shrink-0 text-right text-xs font-normal text-ink-3">{rank}</span>
                      <Link to={teamPath(team)} className="flex items-center gap-2 hover:underline">
                        <TeamLogo team={team} size={20} />
                        <span className="sm:hidden">{team.abbr}</span>
                        <span className="hidden whitespace-nowrap sm:inline">{team.shortName}</span>
                      </Link>
                    </div>
                  </th>
                  {columns.map((c) => (
                    <td key={c.key} className={clsx('px-2.5 py-2 text-right whitespace-nowrap', c.key === sortCol.key ? 'font-semibold text-ink' : 'text-ink-2')}>
                      {c.display(row)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollX>
    </div>
  )
}

function BasicRanking({ seasonType, unit, sortKey, onSort }: { seasonType: number; unit: Unit; sortKey: string; onSort: (key: string) => void }) {
  const { data, error, isPending, refetch } = useTeamStats(seasonType)
  if (error && !data) return <ErrorState error={error} onRetry={() => void refetch()} />
  if (isPending) return <Skeleton className="h-[32rem] rounded-2xl" />
  return (
    <RankingTable
      rows={data?.teams ?? []}
      columns={BASIC_COLUMNS[unit]}
      sortKey={sortKey}
      onSort={onSort}
      caption={`Team-Statistiken ${unit === 'offense' ? 'Offense' : 'Defense'}`}
    />
  )
}

function AdvancedRanking({
  group,
  seasonType,
  season,
  unit,
  sortKey,
  onSort,
}: {
  group: AdvancedGroup
  seasonType: number
  season?: number
  unit: Unit
  sortKey: string
  onSort: (key: string) => void
}) {
  const { data, error, isPending, refetch } = useAdvancedStats()
  const stats = advancedSeason(data, seasonType, season)
  const ftn = hasFtn(stats)
  const columns = useMemo(() => metricsFor(SIDE[unit], group, { ftn }).map((m) => advancedColumn(m, SIDE[unit])), [group, unit, ftn])
  const noun = group === 'tendency' ? 'Tendenzen' : 'Advanced Stats'

  if (error && !data) {
    if (error instanceof AdvancedStatsError && error.status === 404) {
      return <EmptyState title={`${noun} noch nicht verfügbar`}>Die Werte werden täglich aus den nflverse-Daten berechnet.</EmptyState>
    }
    return <ErrorState error={error} onRetry={() => void refetch()} />
  }
  if (isPending) return <Skeleton className="h-[32rem] rounded-2xl" />
  if (!stats) {
    return (
      <EmptyState title={seasonType === 3 ? `Noch keine ${noun} für die Playoffs` : `Noch keine ${noun} für ${season ?? 'diese Saison'}`}>
        nflverse veröffentlicht die Play-by-Play-Daten kurz nach den Spielen, die Werte erscheinen spätestens am nächsten Tag.
      </EmptyState>
    )
  }
  if (columns.length === 0) {
    return (
      <EmptyState title="Noch kein FTN-Charting für diese Saison">
        Blitz-Quote &amp; Co. stammen aus dem FTN-Charting, das nflverse täglich veröffentlicht – die Werte erscheinen, sobald es vorliegt.
      </EmptyState>
    )
  }
  return (
    <div className="space-y-3">
      <RankingTable
        rows={stats.teams}
        columns={columns}
        sortKey={sortKey}
        onSort={onSort}
        caption={`${noun} ${unit === 'offense' ? 'Offense' : 'Defense'}`}
      />
      <div className="space-y-1 px-1 text-xs text-ink-3">
        <p>
          <AdvancedStatsSource stats={stats} />
        </p>
        {group === 'tendency' && (
          <p>
            <FtnSource stats={stats} />
          </p>
        )}
      </div>
      <AdvancedGlossary groups={[group]} ftn={ftn} />
    </div>
  )
}

function TeamStatsView({ seasonType, season }: { seasonType: number; season?: number }) {
  const [kind, setKind] = useHistoryState<StatKind>('kind', 'basic')
  const [unit, setUnit] = useHistoryState<Unit>('unit', 'offense')
  const [sortKey, setSortKey] = useHistoryState<string>('sort', 'ppg')

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SegmentedControl<Unit>
          label="Einheit"
          value={unit}
          onChange={(v) => {
            setUnit(v)
            // Beim Wechsel der Spalten wieder nach der ersten sortieren
            setSortKey(firstColumn(kind, v))
          }}
          options={[
            { value: 'offense', label: 'Offense' },
            { value: 'defense', label: 'Defense' },
          ]}
        />
        <SegmentedControl<StatKind>
          label="Kennzahlen"
          value={kind}
          onChange={(v) => {
            setKind(v)
            setSortKey(firstColumn(v, unit))
          }}
          options={[
            { value: 'basic', label: 'Basis' },
            { value: 'advanced', label: 'Advanced', hint: 'EPA, Success Rate & Co.' },
            { value: 'tendency', label: 'Tendenzen', hint: 'PROE, Play Action, Blitz & Co.' },
          ]}
        />
        <p className="w-full text-xs text-ink-3 sm:ml-auto sm:w-auto">Spaltenkopf antippen zum Sortieren · Rang bezieht sich auf die sortierte Spalte</p>
      </div>
      {kind === 'basic' ? (
        <BasicRanking seasonType={seasonType} unit={unit} sortKey={sortKey} onSort={setSortKey} />
      ) : (
        <AdvancedRanking group={GROUP[kind]} seasonType={seasonType} season={season} unit={unit} sortKey={sortKey} onSort={setSortKey} />
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Seite                                                                */
/* ------------------------------------------------------------------ */

export default function StatsPage() {
  const [view, setView] = useHistoryState<View>('view', 'leaders')
  const leaders = useLeaders(2)
  const [seasonType, setSeasonType] = useHistoryState<number>('seasonType', 2)
  const playoffsAvailable = (leaders.data?.currentSeasonType ?? 2) >= 3
  useDocumentTitle('Statistiken')

  return (
    <div>
      <PageHeader
        title="Statistiken"
        subtitle={leaders.data ? `Saison ${leaders.data.season}` : 'Leader & Team-Rankings'}
        actions={
          <Link
            to="/fantasy"
            className="tap inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:text-ink"
          >
            <SparklesIcon size={14} /> Fantasy
          </Link>
        }
      >
        <div className="flex flex-wrap gap-2">
          <SegmentedControl<View>
            label="Ansicht"
            value={view}
            onChange={setView}
            options={[
              { value: 'leaders', label: 'Spieler-Leader' },
              { value: 'teams', label: 'Team-Rankings' },
            ]}
          />
          {playoffsAvailable && (
            <SegmentedControl
              label="Saisonteil"
              value={String(seasonType)}
              onChange={(v) => setSeasonType(Number(v))}
              options={[
                { value: '2', label: 'Regular Season' },
                { value: '3', label: 'Playoffs' },
              ]}
            />
          )}
        </div>
      </PageHeader>
      {view === 'leaders' ? <LeadersView seasonType={seasonType} /> : <TeamStatsView seasonType={seasonType} season={leaders.data?.season} />}
    </div>
  )
}
