import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useFantasySeason, useFantasyWeek, useSleeperPlayers, useSleeperState, useTrending } from '../api/queries'
import {
  FANTASY_POSITIONS,
  sleeperHeadshot,
  sleeperTeam,
  type FantasyPlayerRow,
  type FantasyPosition,
  type ScoringFormat,
  type TrendingEntry,
} from '../api/sleeper'
import { SearchIcon, TrendDownIcon, TrendUpIcon } from '../components/icons'
import { Headshot, TeamLogo } from '../components/TeamLogo'
import { EmptyState, ErrorState, InjuryBadge, PageHeader, SegmentedControl, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { formatPoints, POSITION_LABELS, SCORING_LABELS, snapShare } from '../lib/fantasy'
import { formatDecimal, formatNumber } from '../lib/format'
import { updateSettings, useSettings } from '../lib/settings'
import { teamByAbbr } from '../lib/teams'

interface Column {
  key: string
  label: string
  title: string
  value: (r: FantasyPlayerRow) => number | undefined
  format?: (v: number) => string
  className?: string
}

const stat = (key: string) => (r: FantasyPlayerRow) => r.stats[key]
const pct = (v: number) => `${formatDecimal(v)} %`

const COLUMNS: Record<FantasyPosition, Column[]> = {
  QB: [
    { key: 'pass_yd', label: 'Pass Yds', title: 'Passing Yards', value: stat('pass_yd'), format: formatNumber },
    { key: 'pass_td', label: 'TD', title: 'Passing Touchdowns', value: stat('pass_td') },
    { key: 'pass_int', label: 'INT', title: 'Interceptions', value: stat('pass_int') },
    { key: 'cmp_pct', label: 'Cmp %', title: 'Completion-Quote', value: stat('cmp_pct'), format: pct, className: 'hidden @lg:table-cell' },
    { key: 'rush_yd', label: 'Rush Yds', title: 'Rushing Yards', value: stat('rush_yd'), className: 'hidden @lg:table-cell' },
    { key: 'rush_td', label: 'Rush TD', title: 'Rushing Touchdowns', value: stat('rush_td'), className: 'hidden @xl:table-cell' },
  ],
  RB: [
    { key: 'rush_att', label: 'Car', title: 'Carries (Läufe)', value: stat('rush_att') },
    { key: 'rush_yd', label: 'Yds', title: 'Rushing Yards', value: stat('rush_yd'), format: formatNumber },
    { key: 'rush_td', label: 'TD', title: 'Rushing Touchdowns', value: stat('rush_td') },
    { key: 'rec', label: 'Rec', title: 'Receptions', value: stat('rec'), className: 'hidden @lg:table-cell' },
    { key: 'rec_yd', label: 'Rec Yds', title: 'Receiving Yards', value: stat('rec_yd'), className: 'hidden @lg:table-cell' },
    { key: 'snap', label: 'Snap %', title: 'Anteil an den Offense-Snaps', value: (r) => snapShare(r.stats), format: (v) => `${v} %`, className: 'hidden @xl:table-cell' },
  ],
  WR: [
    { key: 'rec_tgt', label: 'Tgt', title: 'Targets', value: stat('rec_tgt') },
    { key: 'rec', label: 'Rec', title: 'Receptions', value: stat('rec') },
    { key: 'rec_yd', label: 'Yds', title: 'Receiving Yards', value: stat('rec_yd'), format: formatNumber },
    { key: 'rec_td', label: 'TD', title: 'Receiving Touchdowns', value: stat('rec_td') },
    { key: 'rec_ypr', label: 'Y/R', title: 'Yards pro Catch', value: stat('rec_ypr'), format: (v) => formatDecimal(v), className: 'hidden @lg:table-cell' },
    { key: 'snap', label: 'Snap %', title: 'Anteil an den Offense-Snaps', value: (r) => snapShare(r.stats), format: (v) => `${v} %`, className: 'hidden @xl:table-cell' },
  ],
  TE: [
    { key: 'rec_tgt', label: 'Tgt', title: 'Targets', value: stat('rec_tgt') },
    { key: 'rec', label: 'Rec', title: 'Receptions', value: stat('rec') },
    { key: 'rec_yd', label: 'Yds', title: 'Receiving Yards', value: stat('rec_yd'), format: formatNumber },
    { key: 'rec_td', label: 'TD', title: 'Receiving Touchdowns', value: stat('rec_td') },
    { key: 'rec_ypr', label: 'Y/R', title: 'Yards pro Catch', value: stat('rec_ypr'), format: (v) => formatDecimal(v), className: 'hidden @lg:table-cell' },
    { key: 'snap', label: 'Snap %', title: 'Anteil an den Offense-Snaps', value: (r) => snapShare(r.stats), format: (v) => `${v} %`, className: 'hidden @xl:table-cell' },
  ],
  K: [
    { key: 'fgm', label: 'FGM', title: 'Field Goals verwandelt', value: stat('fgm') },
    { key: 'fga', label: 'FGA', title: 'Field-Goal-Versuche', value: stat('fga') },
    { key: 'fgm_pct', label: 'FG %', title: 'Field-Goal-Quote', value: stat('fgm_pct'), format: pct },
    { key: 'fgm_50p', label: '50+', title: 'Field Goals ab 50 Yards', value: stat('fgm_50p'), className: 'hidden @lg:table-cell' },
    { key: 'fgm_lng', label: 'Long', title: 'Längstes Field Goal', value: stat('fgm_lng'), className: 'hidden @lg:table-cell' },
    { key: 'xpm', label: 'XPM', title: 'Extrapunkte', value: stat('xpm'), className: 'hidden @xl:table-cell' },
  ],
  DEF: [
    { key: 'sack', label: 'Sacks', title: 'Sacks', value: stat('sack') },
    { key: 'int', label: 'INT', title: 'Interceptions', value: stat('int') },
    { key: 'fum_rec', label: 'FR', title: 'Eroberte Fumbles', value: stat('fum_rec') },
    { key: 'def_td', label: 'TD', title: 'Defense-Touchdowns', value: (r) => (r.stats.def_td ?? 0) + (r.stats.def_st_td ?? 0) },
    { key: 'pts_allow', label: 'PA', title: 'Zugelassene Punkte', value: stat('pts_allow'), className: 'hidden @lg:table-cell' },
    { key: 'yds_allow', label: 'YA', title: 'Zugelassene Yards', value: stat('yds_allow'), format: formatNumber, className: 'hidden @xl:table-cell' },
  ],
}

const PAGE = 40

/** Sichtbarkeit nach verfügbarer Breite: zwei Stat-Spalten immer, weitere je nach Container */
function columnClass(c: Column, index: number): string | undefined {
  if (c.className) return c.className
  return index < 2 ? undefined : 'hidden @md:table-cell'
}

/* ------------------------------------------------------------------ */
/* Trends                                                               */
/* ------------------------------------------------------------------ */

function TrendingList({ type }: { type: 'add' | 'drop' }) {
  const { data, error, isPending } = useTrending(type, 8)
  const entries: TrendingEntry[] = data ?? []
  const players = useSleeperPlayers(entries.filter((e) => /^\d+$/.test(e.playerId)).map((e) => e.playerId))
  const byId = new Map(players.map((q) => [q.data?.playerId, q.data]))
  const Icon = type === 'add' ? TrendUpIcon : TrendDownIcon

  return (
    <section className="card p-3">
      <h2 className="flex items-center gap-2 px-1 pb-2 text-sm font-semibold">
        <span className={clsx('flex h-6 w-6 items-center justify-center rounded-full', type === 'add' ? 'bg-good-soft text-good' : 'bg-critical-soft text-critical')}>
          <Icon size={14} />
        </span>
        {type === 'add' ? 'Meist hinzugefügt' : 'Meist entfernt'}
        <span className="font-normal text-ink-3">· 24 h</span>
      </h2>
      {error && !data && <p className="px-1 text-sm text-ink-2">Trends nicht verfügbar.</p>}
      {isPending && <Skeleton className="h-40" />}
      <ol className="space-y-0.5">
        {entries.map((e, i) => {
          const p = byId.get(e.playerId)
          const isDef = !/^\d+$/.test(e.playerId)
          const team = isDef ? sleeperTeam(e.playerId) : sleeperTeam(p?.team)
          const name = isDef ? (team?.displayName ?? e.playerId) : (p?.name ?? '…')
          return (
            <li key={e.playerId}>
              <Link to={`/fantasy/${e.playerId}`} className="tap-row flex items-center gap-2.5 rounded-lg px-1 py-1.5 hover:bg-surface-2">
                <span className="w-4 text-right text-xs text-ink-3 tabular">{i + 1}</span>
                {isDef && team ? <TeamLogo team={team} size={28} /> : <Headshot src={sleeperHeadshot(e.playerId)} name={name} size={28} espn={false} />}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                    <span className="truncate">{name}</span>
                    <InjuryBadge status={p?.injuryStatus} />
                  </div>
                  <div className="text-[11px] text-ink-3">{[isDef ? 'DEF' : p?.position, team?.abbr].filter(Boolean).join(' · ')}</div>
                </div>
                <span className="text-xs text-ink-2 tabular">{formatNumber(e.count)}</span>
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Rankings                                                             */
/* ------------------------------------------------------------------ */

function RankingTable({
  rows,
  position,
  scoring,
  weekly,
}: {
  rows: FantasyPlayerRow[]
  position: FantasyPosition
  scoring: ScoringFormat
  weekly: boolean
}) {
  const { favoriteTeamId } = useSettings()
  const [sortKey, setSortKey] = useState<string>('pts')
  const [limit, setLimit] = useState(PAGE)
  const columns = COLUMNS[position]

  const sorted = useMemo(() => {
    const value = (r: FantasyPlayerRow): number => {
      if (sortKey === 'pts') return r.pts[scoring]
      if (sortKey === 'ppg') return r.gp ? r.pts[scoring] / r.gp : 0
      if (sortKey === 'gp') return r.gp
      return columns.find((c) => c.key === sortKey)?.value(r) ?? -Infinity
    }
    // Bei "Punkte gegen" (PA/YA) ist weniger besser
    const ascending = sortKey === 'pts_allow' || sortKey === 'yds_allow'
    return [...rows].sort((a, b) => (ascending ? value(a) - value(b) : value(b) - value(a)))
  }, [rows, sortKey, scoring, columns])

  const header = (key: string, label: string, title: string, className?: string) => (
    <th key={key} scope="col" className={clsx('px-1 py-1.5 text-right font-medium', className)} aria-sort={sortKey === key ? 'descending' : 'none'}>
      <button
        type="button"
        onClick={() => setSortKey(key)}
        title={title}
        className={clsx('tap-dim rounded-md px-1.5 py-1 whitespace-nowrap', sortKey === key ? 'bg-accent-soft font-semibold text-accent-ink' : 'hover:text-ink')}
      >
        {label}
      </button>
    </th>
  )

  return (
    <div className="card @container overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap tabular">
          <caption className="sr-only">Fantasy-Rangliste {POSITION_LABELS[position]}</caption>
          <thead>
            <tr className="border-b border-line text-[11px] text-ink-3">
              <th scope="col" className="py-2.5 pl-4 text-left font-medium">#</th>
              <th scope="col" className="py-2.5 pr-2 text-left font-medium">Spieler</th>
              {!weekly && header('gp', 'Sp', 'Spiele')}
              {header('pts', 'Pkt', `Fantasy-Punkte (${SCORING_LABELS[scoring]})`)}
              {!weekly && header('ppg', 'Ø', 'Punkte pro Spiel', 'hidden @md:table-cell')}
              {columns.map((c, i) => header(c.key, c.label, c.title, columnClass(c, i)))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, limit).map((r, i) => {
              const team = teamByAbbr(r.team)
              const fav = team?.id === favoriteTeamId
              return (
                <tr key={r.playerId} className={clsx('border-b border-line last:border-0', fav && 'bg-accent-soft')}>
                  <td className="py-2 pl-4 text-xs text-ink-3">{i + 1}</td>
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    <Link to={`/fantasy/${r.playerId}`} className="flex items-center gap-2.5 hover:underline">
                      {r.position === 'DEF' && team ? (
                        <TeamLogo team={team} size={30} />
                      ) : (
                        <Headshot src={sleeperHeadshot(r.playerId)} name={r.name} size={30} espn={false} />
                      )}
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="max-w-[8.5rem] truncate @lg:max-w-none">{r.name}</span>
                          <InjuryBadge status={r.injuryStatus} />
                        </span>
                        <span className="block text-[11px] font-normal text-ink-3">
                          {r.team ?? 'FA'}
                          {weekly && r.opponent ? ` vs ${r.opponent}` : ''}
                          {!weekly && r.posRank[scoring] ? ` · ${r.position}${r.posRank[scoring]}` : ''}
                        </span>
                      </span>
                    </Link>
                  </th>
                  {!weekly && <td className="px-2.5 py-2 text-right text-ink-2">{r.gp}</td>}
                  <td className="px-2.5 py-2 text-right font-semibold">{formatPoints(r.pts[scoring])}</td>
                  {!weekly && <td className="hidden px-2.5 py-2 text-right text-ink-2 @md:table-cell">{formatPoints(r.gp ? r.pts[scoring] / r.gp : 0)}</td>}
                  {columns.map((c) => {
                    const v = c.value(r)
                    return (
                      <td key={c.key} className={clsx('px-2.5 py-2 text-right text-ink-2', columnClass(c, columns.indexOf(c)))}>
                        {v === undefined ? '–' : c.format ? c.format(v) : formatNumber(v)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {sorted.length > limit && (
        <div className="border-t border-line p-2 text-center">
          <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="tap-dim rounded-full px-4 py-1.5 text-sm font-medium text-accent-ink hover:bg-accent-soft">
            Weitere {Math.min(PAGE, sorted.length - limit)} anzeigen
          </button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Seite                                                                */
/* ------------------------------------------------------------------ */

export default function FantasyPage() {
  const [params, setParams] = useSearchParams()
  const { scoring } = useSettings()
  const state = useSleeperState()
  const position = (FANTASY_POSITIONS as string[]).includes(params.get('pos') ?? '') ? (params.get('pos') as FantasyPosition) : 'QB'
  const weekParam = Number.parseInt(params.get('week') ?? '', 10)
  const week = Number.isFinite(weekParam) && weekParam > 0 ? weekParam : undefined
  const [query, setQuery] = useState('')
  useDocumentTitle('Fantasy')

  const season = state.data?.statsSeason
  const seasonQuery = useFantasySeason(week ? undefined : season, position)
  const weekQuery = useFantasyWeek(week ? season : undefined, week, [position])
  const active = week ? weekQuery : seasonQuery

  const lastWeek =
    state.data && state.data.statsSeason === state.data.season && state.data.seasonType === 'regular'
      ? Math.max(1, Math.min(18, state.data.displayWeek))
      : 18

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true, preventScrollReset: true })
  }

  const q = query.trim().toLowerCase()
  const rows = (active.data ?? []).filter((r) => !q || r.name.toLowerCase().includes(q) || r.team?.toLowerCase() === q)

  return (
    <div>
      <PageHeader title="Fantasy" subtitle={season ? `Saison ${season} · Rankings & Trends via Sleeper` : 'Rankings & Trends via Sleeper'}>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<FantasyPosition>
            label="Position"
            value={position}
            onChange={(p) => setParam('pos', p === 'QB' ? undefined : p)}
            options={FANTASY_POSITIONS.map((p) => ({ value: p, label: p, hint: POSITION_LABELS[p] }))}
          />
          <SegmentedControl<ScoringFormat>
            label="Wertung"
            value={scoring}
            onChange={(s) => updateSettings({ scoring: s })}
            options={(Object.keys(SCORING_LABELS) as ScoringFormat[]).map((k) => ({ value: k, label: SCORING_LABELS[k] }))}
          />
          <label>
            <span className="sr-only">Zeitraum</span>
            <select
              value={week ?? ''}
              onChange={(e) => setParam('week', e.target.value || undefined)}
              className="rounded-xl border border-line bg-surface px-3 py-1.5 text-sm outline-none focus:border-accent"
            >
              <option value="">Gesamte Saison</option>
              {Array.from({ length: lastWeek }, (_, i) => lastWeek - i).map((w) => (
                <option key={w} value={w}>
                  Woche {w}
                </option>
              ))}
            </select>
          </label>
        </div>
      </PageHeader>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-ink-2">
              {POSITION_LABELS[position]} · {week ? `Woche ${week}` : 'Saison'}
            </h2>
            <label className="relative block w-44">
              <span className="sr-only">Spieler suchen</span>
              <SearchIcon size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Suchen"
                className="w-full rounded-full border border-line bg-surface py-1.5 pr-3 pl-8 text-sm outline-none placeholder:text-ink-3 focus:border-accent"
              />
            </label>
          </div>
          {(state.error || active.error) && !active.data && (
            <ErrorState error={state.error ?? active.error} onRetry={() => void (state.error ? state.refetch() : active.refetch())} />
          )}
          {(state.isPending || active.isPending) && !active.error && <Skeleton className="h-[30rem] rounded-2xl" />}
          {active.data && rows.length === 0 && <EmptyState title="Keine Spieler gefunden" />}
          {active.data && rows.length > 0 && (
            <RankingTable key={`${position}-${week ?? 'season'}`} rows={rows} position={position} scoring={scoring} weekly={Boolean(week)} />
          )}
          <p className="px-1 text-xs text-ink-3">
            Punkte nach Sleeper-Standardwertung ({SCORING_LABELS[scoring]}). Q/D/O/IR = Verletzungsstatus. Snap % = Anteil an den Offense-Snaps des Teams.
          </p>
        </div>
        <aside className="space-y-4">
          <TrendingList type="add" />
          <TrendingList type="drop" />
          <p className="px-1 text-xs text-ink-3">Waiver-Trends: wie oft Spieler in Sleeper-Ligen in den letzten 24 Stunden hinzugefügt bzw. entfernt wurden.</p>
        </aside>
      </div>
    </div>
  )
}
