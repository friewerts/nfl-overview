import clsx from 'clsx'
import { Link } from 'react-router'
import type { Drive, Game, GameLeader, GameSummary, PlayerStatCategory, ScoringPlay, TeamInfo } from '../../api/types'
import { formatDay, formatNumber, formatTime } from '../../lib/format'
import { periodLabel } from '../../lib/game'
import { Headshot, TeamLogo } from '../TeamLogo'
import { EmptyState, InjuryBadge, ScrollX, SectionTitle } from '../ui'

function teamFor(game: Game, teamId?: string): TeamInfo | undefined {
  if (!teamId) return undefined
  if (game.home.team.id === teamId) return game.home.team
  if (game.away.team.id === teamId) return game.away.team
  return undefined
}

/* ------------------------------------------------------------------ */
/* Scoring Plays                                                        */
/* ------------------------------------------------------------------ */

export function ScoringPlays({ plays, game }: { plays: ScoringPlay[]; game: Game }) {
  if (plays.length === 0) {
    return <EmptyState title="Noch keine Punkte">Sobald gepunktet wird, erscheinen die Scores hier.</EmptyState>
  }
  const byPeriod = new Map<number, ScoringPlay[]>()
  for (const p of plays) byPeriod.set(p.period, [...(byPeriod.get(p.period) ?? []), p])
  return (
    <div className="card divide-y divide-line">
      {[...byPeriod.entries()].map(([period, list]) => (
        <div key={period}>
          <div className="bg-surface-2 px-4 py-1.5 text-xs font-semibold text-ink-2">
            {period <= 4 ? `${period}. Viertel` : periodLabel(period)}
          </div>
          <ul className="divide-y divide-line">
            {list.map((p) => {
              const team = teamFor(game, p.teamId)
              return (
                <li key={p.id} className="flex items-start gap-3 px-4 py-3">
                  {team ? <TeamLogo team={team} size={24} className="mt-0.5" /> : <span className="w-6" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-ink-3">
                      <span className="rounded bg-surface-3 px-1.5 py-0.5 font-bold text-ink-2">{p.type || 'PTS'}</span>
                      <span className="tabular">{p.clock}</span>
                    </div>
                    <p className="mt-1 text-sm">{p.text}</p>
                  </div>
                  <div className="shrink-0 text-right text-sm font-semibold tabular">
                    <span className={clsx(p.teamId === game.away.team.id ? 'text-ink' : 'text-ink-3')}>{p.awayScore}</span>
                    <span className="text-ink-3"> – </span>
                    <span className={clsx(p.teamId === game.home.team.id ? 'text-ink' : 'text-ink-3')}>{p.homeScore}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Leader                                                               */
/* ------------------------------------------------------------------ */

const LEADER_TITLES: Record<string, string> = {
  passingYards: 'Passing',
  passingLeader: 'Passing',
  rushingYards: 'Rushing',
  rushingLeader: 'Rushing',
  receivingYards: 'Receiving',
  receivingLeader: 'Receiving',
  sacks: 'Sacks',
  sacksLeader: 'Sacks',
  totalTackles: 'Tackles',
  tacklesLeader: 'Tackles',
}

function LeaderRow({ leader }: { leader: GameLeader }) {
  return (
    <Link to={`/players/${leader.athleteId}`} className="tap-row flex items-center gap-3 rounded-xl p-2 hover:bg-surface-2">
      <Headshot src={leader.headshot} name={leader.name} size={40} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">
          {leader.name} <span className="font-normal text-ink-3">{leader.position}</span>
        </div>
        <div className="truncate text-xs text-ink-2 tabular">{leader.value}</div>
      </div>
    </Link>
  )
}

export function GameLeaders({ summary }: { summary: GameSummary }) {
  const { game } = summary
  const teams = [game.away, game.home].map((c) => ({
    team: c.team,
    leaders: summary.leaders.find((l) => l.teamId === c.team.id)?.leaders ?? [],
  }))
  if (teams.every((t) => t.leaders.length === 0)) return null
  return (
    <section>
      <SectionTitle>{game.state === 'pre' ? 'Saison-Leader' : 'Top-Spieler'}</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {teams.map(({ team, leaders }) => (
          <div key={team.id} className="card p-2">
            <div className="flex items-center gap-2 px-2 pt-1 pb-2 text-sm font-semibold">
              <TeamLogo team={team} size={20} /> {team.displayName}
            </div>
            {leaders.slice(0, 5).map((l) => (
              <div key={`${l.category}-${l.athleteId}`}>
                <div className="px-2 pt-1 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
                  {LEADER_TITLES[l.category] ?? l.label}
                </div>
                <LeaderRow leader={l} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Team-Statistiken (Vergleich)                                         */
/* ------------------------------------------------------------------ */

/** Erste Zahl eines Strings ("9-16" → 9, "32:04" → 32*60+4, "28/43" → 28) */
function leadingValue(text: string): number | undefined {
  const clock = /^(\d+):(\d{2})$/.exec(text)
  if (clock) return Number(clock[1]) * 60 + Number(clock[2])
  const n = /^-?\d+(\.\d+)?/.exec(text.replace(',', '.'))
  return n ? Number(n[0]) : undefined
}

export function TeamStatsComparison({ summary }: { summary: GameSummary }) {
  const { game, teamStats } = summary
  if (teamStats.length === 0) return <EmptyState title="Noch keine Team-Statistiken" />
  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between text-sm font-semibold">
        <span className="flex items-center gap-2">
          <TeamLogo team={game.away.team} size={22} /> {game.away.team.abbr}
        </span>
        <span className="flex items-center gap-2">
          {game.home.team.abbr} <TeamLogo team={game.home.team} size={22} />
        </span>
      </div>
      <dl className="space-y-3">
        {teamStats.map((row) => {
          const a = leadingValue(row.away)
          const h = leadingValue(row.home)
          const total = a !== undefined && h !== undefined && a + h > 0 ? a + h : undefined
          return (
            <div key={row.name}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="w-20 font-semibold tabular">{row.away}</span>
                <dt className="flex-1 text-center text-xs text-ink-2">{row.label}</dt>
                <span className="w-20 text-right font-semibold tabular">{row.home}</span>
              </div>
              {total !== undefined && a !== undefined && h !== undefined && (
                <div className="mt-1 flex h-1.5 gap-0.5" aria-hidden="true">
                  <div className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-surface-3">
                    <div className="rounded-l-full bg-[var(--series-1)]" style={{ width: `${(a / Math.max(a, h)) * 100}%` }} />
                  </div>
                  <div className="flex flex-1 overflow-hidden rounded-r-full bg-surface-3">
                    <div className="rounded-r-full bg-[var(--series-1)]" style={{ width: `${(h / Math.max(a, h)) * 100}%` }} />
                  </div>
                </div>
              )}
              <dd className="sr-only">
                {game.away.team.abbr} {row.away}, {game.home.team.abbr} {row.home}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Spieler-Statistiken (Boxscore)                                       */
/* ------------------------------------------------------------------ */

function StatTable({ category, team }: { category: PlayerStatCategory; team: TeamInfo }) {
  return (
    <ScrollX>
      <table className="w-full min-w-[22rem] text-sm tabular">
        <caption className="sr-only">
          {category.label} – {team.displayName}
        </caption>
        <thead>
          <tr className="text-[11px] text-ink-3">
            <th scope="col" className="sticky-edge sticky left-0 bg-surface py-1.5 pr-2 text-left font-medium">
              <span className="flex items-center gap-1.5">
                <TeamLogo team={team} size={16} /> {team.abbr}
              </span>
            </th>
            {category.columns.map((c, i) => (
              <th key={`${c}-${i}`} scope="col" className="px-1.5 py-1.5 text-right font-medium whitespace-nowrap">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {category.athletes.map((a) => (
            <tr key={a.id || a.name} className="border-t border-line">
              {/* Kürzen im inneren Span: overflow:hidden an der Zelle würde die .sticky-edge-Kante abschneiden */}
              <th scope="row" className="sticky-edge sticky left-0 bg-surface py-1.5 pr-2 text-left font-medium">
                <span className="block max-w-[10rem] truncate">
                  {a.id ? (
                    <Link to={`/players/${a.id}`} className="hover:underline">
                      {a.name}
                    </Link>
                  ) : (
                    a.name
                  )}
                </span>
              </th>
              {a.stats.map((s, i) => (
                <td key={i} className="px-1.5 py-1.5 text-right text-ink-2">
                  {s}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollX>
  )
}

export function PlayerStats({ summary }: { summary: GameSummary }) {
  const { game, playerStats } = summary
  const order = [game.away.team, game.home.team]
  const names = [...new Set(playerStats.flatMap((p) => p.categories.map((c) => c.name)))]
  if (names.length === 0) return <EmptyState title="Noch keine Spielerstatistiken" />
  return (
    <div className="space-y-4">
      {names.map((name) => {
        const entries = order
          .map((team) => ({ team, category: playerStats.find((p) => p.teamId === team.id)?.categories.find((c) => c.name === name) }))
          .filter((e): e is { team: TeamInfo; category: PlayerStatCategory } => Boolean(e.category))
        if (entries.length === 0) return null
        return (
          <section key={name} className="card p-4">
            <h3 className="mb-2 text-sm font-semibold">{entries[0]!.category.label}</h3>
            <div className="space-y-4">
              {entries.map((e) => (
                <StatTable key={e.team.id} category={e.category} team={e.team} />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Drives                                                               */
/* ------------------------------------------------------------------ */

export function Drives({ drives, game }: { drives: Drive[]; game: Game }) {
  if (drives.length === 0) return <EmptyState title="Noch keine Drives" />
  return (
    <ul className="card divide-y divide-line">
      {[...drives].reverse().map((d) => {
        const team = teamFor(game, d.teamId)
        return (
          <li key={d.id} className="flex items-center gap-3 px-4 py-3">
            {team ? <TeamLogo team={team} size={24} /> : <span className="w-6" />}
            <div className="min-w-0 flex-1">
              <div className={clsx('text-sm font-semibold', d.isScore && 'text-good')}>{d.result || '–'}</div>
              <div className="truncate text-xs text-ink-2">{d.description}</div>
            </div>
            {d.startPeriod && (
              <div className="shrink-0 text-right text-xs text-ink-3 tabular">
                {periodLabel(d.startPeriod)} {d.startClock}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Spielinfos & Verletzungen                                            */
/* ------------------------------------------------------------------ */

export function GameInfo({ summary }: { summary: GameSummary }) {
  const { game } = summary
  const rows: [string, string][] = []
  rows.push(['Anstoß', game.timeValid ? `${formatDay(game.date)}, ${formatTime(game.date)} Uhr` : `${formatDay(game.date)}, Uhrzeit offen`])
  if (game.venue?.name) {
    rows.push(['Stadion', [game.venue.name, [game.venue.city, game.venue.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')])
  }
  if (game.broadcasts.length) rows.push(['TV/Stream (USA)', game.broadcasts.join(', ')])
  if (game.odds?.details) {
    rows.push(['Quote', `${game.odds.details}${game.odds.overUnder ? ` · Over/Under ${game.odds.overUnder}` : ''}${game.odds.provider ? ` (${game.odds.provider})` : ''}`])
  }
  if (game.weather && !game.venue?.indoor) {
    const temp = game.weather.temperature !== undefined ? `${Math.round(((game.weather.temperature - 32) * 5) / 9)} °C` : undefined
    const text = [game.weather.text, temp].filter(Boolean).join(' · ')
    if (text) rows.push(['Wetter (Prognose)', text])
  }
  if (summary.attendance) rows.push(['Zuschauer', formatNumber(summary.attendance)])
  return (
    <section>
      <SectionTitle>Spielinfos</SectionTitle>
      <dl className="card divide-y divide-line text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-4 px-4 py-2.5">
            <dt className="w-32 shrink-0 text-ink-2">{k}</dt>
            <dd className="min-w-0 flex-1">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function Injuries({ summary }: { summary: GameSummary }) {
  const { game, injuries } = summary
  const teams = [game.away.team, game.home.team]
    .map((team) => ({ team, players: injuries.find((i) => i.teamId === team.id)?.players ?? [] }))
    .filter((t) => t.players.length > 0)
  if (teams.length === 0) return null
  return (
    <section>
      <SectionTitle>Verletzungen</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {teams.map(({ team, players }) => (
          <div key={team.id} className="card p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <TeamLogo team={team} size={20} /> {team.displayName}
            </div>
            <ul className="space-y-1.5">
              {players.map((p) => (
                <li key={`${p.id}-${p.name}`} className="flex items-center gap-2 text-sm">
                  <InjuryBadge status={p.status} />
                  <Link to={`/players/${p.id}`} className="truncate hover:underline">
                    {p.name}
                  </Link>
                  <span className="text-xs text-ink-3">{p.position}</span>
                  {p.detail && <span className="ml-auto truncate text-xs text-ink-3">{p.detail}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
