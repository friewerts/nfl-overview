/**
 * ESPN-Rohdaten → app-interne Modelle (src/api/types.ts).
 *
 * Die ESPN-API ist inoffiziell und uneinheitlich (Scores mal als String, mal als
 * Objekt; Rekorde mal unter `records`, mal unter `record` …). Alles hier ist daher
 * defensiv geschrieben: fehlende Felder führen zu leeren Werten, nie zu Exceptions.
 */
import { teamByAbbr, teamById } from '../lib/teams'
import type {
  CalendarWeek,
  Competitor,
  ConferenceStandings,
  DivisionStandings,
  Drive,
  Game,
  GameLeader,
  GameSituation,
  GameState,
  GameSummary,
  LeaderCategory,
  Leaders,
  NewsArticle,
  PlayerStatCategory,
  Roster,
  RosterGroup,
  RosterPlayer,
  ScheduleGame,
  Scoreboard,
  ScoringPlay,
  Standings,
  StandingsEntry,
  StatValue,
  TeamInfo,
  TeamSchedule,
  TeamStatLine,
  TeamStatRow,
  TeamStats,
} from './types'

/* eslint-disable @typescript-eslint/no-explicit-any -- Rohdaten der ESPN-API sind untypisiert */
type Raw = any

/* ------------------------------------------------------------------ */
/* Helfer                                                               */
/* ------------------------------------------------------------------ */

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback
  if (typeof value === 'string') {
    const n = Number(value.replace(/,/g, ''))
    return Number.isFinite(n) ? n : fallback
  }
  if (value && typeof value === 'object' && 'value' in value) return toNumber((value as { value: unknown }).value, fallback)
  return fallback
}

function str(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined
  if (typeof value === 'number') return String(value)
  return undefined
}

function hexColor(value: unknown, fallback: string): string {
  const s = str(value)
  if (!s) return fallback
  return s.startsWith('#') ? s.toLowerCase() : `#${s.toLowerCase()}`
}

function logoFrom(raw: Raw, dark = false): string | undefined {
  if (dark && str(raw?.logoDark)) return raw.logoDark
  if (!dark && str(raw?.logo)) return raw.logo
  const logos: Raw[] = Array.isArray(raw?.logos) ? raw.logos : []
  const match = logos.find((l) => Array.isArray(l?.rel) && l.rel.includes(dark ? 'dark' : 'default'))
  return match?.href ?? logos[0]?.href
}

/** Baut eine TeamInfo aus Rohdaten und ergänzt sie mit den statischen Stammdaten. */
export function teamInfo(raw: Raw): TeamInfo {
  const meta = teamById(str(raw?.id)) ?? teamByAbbr(str(raw?.abbreviation))
  const abbr = str(raw?.abbreviation) ?? meta?.abbr ?? '?'
  return {
    id: str(raw?.id) ?? meta?.id ?? abbr,
    abbr,
    name: meta?.name ?? str(raw?.name) ?? str(raw?.shortDisplayName) ?? abbr,
    displayName: meta?.displayName ?? str(raw?.displayName) ?? abbr,
    shortName: meta?.shortName ?? str(raw?.shortDisplayName) ?? str(raw?.name) ?? abbr,
    location: meta?.location ?? str(raw?.location) ?? '',
    color: meta?.color ?? hexColor(raw?.color, '#6b7280'),
    altColor: meta?.altColor ?? hexColor(raw?.alternateColor, '#9ca3af'),
    logo: meta?.logo ?? logoFrom(raw),
    logoDark: meta?.logoDark ?? logoFrom(raw, true),
  }
}

function gameState(raw: Raw): GameState {
  const state = str(raw?.type?.state)
  return state === 'in' || state === 'post' ? state : 'pre'
}

function recordSummary(raw: Raw): string | undefined {
  const list: Raw[] = Array.isArray(raw?.records) ? raw.records : Array.isArray(raw?.record) ? raw.record : []
  const total = list.find((r) => r?.type === 'total' || r?.name === 'overall') ?? list[0]
  return str(total?.summary) ?? str(total?.displayValue)
}

function normalizeCompetitor(raw: Raw, state: GameState): Competitor {
  const linescores: Raw[] = Array.isArray(raw?.linescores) ? raw.linescores : []
  const hasScore = state !== 'pre' && raw?.score !== undefined && raw?.score !== null && raw?.score !== ''
  return {
    team: teamInfo(raw?.team),
    homeAway: raw?.homeAway === 'home' ? 'home' : 'away',
    score: hasScore ? toNumber(raw.score) : null,
    winner: raw?.winner === true,
    record: recordSummary(raw),
    linescores: linescores.map((l) => toNumber(l?.value ?? l?.displayValue)),
  }
}

function normalizeGameLeaders(list: Raw[]): GameLeader[] {
  const out: GameLeader[] = []
  for (const cat of Array.isArray(list) ? list : []) {
    const top = Array.isArray(cat?.leaders) ? cat.leaders[0] : undefined
    const athlete = top?.athlete
    if (!athlete) continue
    out.push({
      category: str(cat?.name) ?? '',
      label: str(cat?.shortDisplayName) ?? str(cat?.displayName) ?? '',
      athleteId: str(athlete.id) ?? '',
      name: str(athlete.displayName) ?? str(athlete.fullName) ?? '',
      shortName: str(athlete.shortName) ?? str(athlete.displayName) ?? '',
      headshot: typeof athlete.headshot === 'string' ? athlete.headshot : str(athlete.headshot?.href),
      position: str(athlete.position?.abbreviation),
      teamId: str(athlete.team?.id) ?? str(top?.team?.id),
      value: str(top?.displayValue) ?? '',
    })
  }
  return out
}

function normalizeSituation(raw: Raw): GameSituation | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const prob = raw.lastPlay?.probability
  return {
    possessionTeamId: str(raw.possession),
    downDistance: str(raw.downDistanceText),
    shortDownDistance: str(raw.shortDownDistanceText),
    possessionText: str(raw.possessionText),
    isRedZone: raw.isRedZone === true,
    lastPlay: str(raw.lastPlay?.text),
    homeWinPct: typeof prob?.homeWinPercentage === 'number' ? prob.homeWinPercentage : undefined,
  }
}

function normalizeStatusObj(raw: Raw) {
  return {
    name: str(raw?.type?.name) ?? 'STATUS_SCHEDULED',
    detail: str(raw?.type?.detail) ?? '',
    shortDetail: str(raw?.type?.shortDetail) ?? '',
    period: toNumber(raw?.period),
    clock: str(raw?.displayClock) ?? '',
    completed: raw?.type?.completed === true,
  }
}

/** Ein Event aus dem Scoreboard (oder ein Header aus der Summary) → Game */
export function normalizeGame(event: Raw, competitionOverride?: Raw): Game {
  const comp: Raw = competitionOverride ?? event?.competitions?.[0] ?? {}
  const statusRaw = comp.status ?? event?.status
  const state = gameState(statusRaw)
  const competitors: Raw[] = Array.isArray(comp.competitors) ? comp.competitors : []
  const homeRaw = competitors.find((c) => c?.homeAway === 'home') ?? competitors[0]
  const awayRaw = competitors.find((c) => c?.homeAway === 'away') ?? competitors[1]
  const home = normalizeCompetitor(homeRaw, state)
  const away = normalizeCompetitor(awayRaw, state)

  const broadcasts = new Set<string>()
  for (const b of Array.isArray(comp.broadcasts) ? comp.broadcasts : []) {
    for (const n of Array.isArray(b?.names) ? b.names : []) if (str(n)) broadcasts.add(n)
    if (str(b?.media?.shortName)) broadcasts.add(b.media.shortName)
  }

  const odds = Array.isArray(comp.odds) ? comp.odds[0] : undefined
  const headline = Array.isArray(comp.headlines) ? comp.headlines[0] : undefined
  const note = Array.isArray(comp.notes) ? comp.notes.find((n: Raw) => str(n?.headline)) : undefined
  const weather = event?.weather ?? comp.weather

  let situation = normalizeSituation(comp.situation)
  if (state === 'in') {
    // Fallback: Die Summary markiert den Ballbesitz am Competitor statt in `situation`
    const withBall = competitors.find((c) => c?.possession === true)
    if (withBall) {
      situation = situation ?? { isRedZone: false }
      situation.possessionTeamId ??= str(withBall.team?.id) ?? str(withBall.id)
    }
  }

  const timeouts = comp.situation
  if (timeouts) {
    if (typeof timeouts.homeTimeouts === 'number') home.timeouts = timeouts.homeTimeouts
    if (typeof timeouts.awayTimeouts === 'number') away.timeouts = timeouts.awayTimeouts
  }

  return {
    id: str(event?.id) ?? str(comp.id) ?? '',
    date: str(comp.date) ?? str(event?.date) ?? '',
    timeValid: (comp.timeValid ?? event?.timeValid) !== false,
    state,
    status: normalizeStatusObj(statusRaw),
    away,
    home,
    venue: comp.venue
      ? {
          name: str(comp.venue.fullName) ?? '',
          city: str(comp.venue.address?.city),
          state: str(comp.venue.address?.state),
          indoor: typeof comp.venue.indoor === 'boolean' ? comp.venue.indoor : undefined,
        }
      : undefined,
    broadcasts: [...broadcasts],
    odds: str(odds?.details)
      ? {
          details: odds.details,
          overUnder: typeof odds.overUnder === 'number' ? odds.overUnder : undefined,
          provider: str(odds.provider?.displayName) ?? str(odds.provider?.name),
        }
      : undefined,
    situation: state === 'in' ? situation : undefined,
    headline: str(headline?.shortLinkText) ?? str(headline?.description),
    note: str(note?.headline),
    neutralSite: comp.neutralSite === true,
    weather:
      str(weather?.displayValue) || typeof weather?.temperature === 'number'
        ? { text: str(weather.displayValue) ?? '', temperature: typeof weather.temperature === 'number' ? weather.temperature : undefined }
        : undefined,
    leaders: normalizeGameLeaders(comp.leaders),
    season: event?.season?.year ? toNumber(event.season.year) : undefined,
    seasonType: event?.season?.type ? toNumber(event.season.type) : undefined,
    week: typeof event?.week === 'number' ? event.week : event?.week?.number ? toNumber(event.week.number) : undefined,
  }
}

/* ------------------------------------------------------------------ */
/* Kalender / Wochen                                                    */
/* ------------------------------------------------------------------ */

export function weekLabels(seasonType: number, week: number, rawLabel?: string): { label: string; shortLabel: string } {
  const raw = rawLabel ?? ''
  if (seasonType === 1) {
    if (/hall of fame/i.test(raw) || (!raw && week === 1)) return { label: 'Hall of Fame Game', shortLabel: 'HOF' }
    const n = /(\d+)/.exec(raw)?.[1] ?? String(Math.max(1, week - 1))
    return { label: `Preseason · Woche ${n}`, shortLabel: `P${n}` }
  }
  if (seasonType === 3) {
    if (/wild\s*card/i.test(raw)) return { label: 'Wild Card Round', shortLabel: 'WC' }
    if (/divisional/i.test(raw)) return { label: 'Divisional Round', shortLabel: 'DIV' }
    if (/conference|championship/i.test(raw)) return { label: 'Conference Championships', shortLabel: 'CONF' }
    if (/pro\s*bowl/i.test(raw)) return { label: 'Pro Bowl', shortLabel: 'PB' }
    if (/super\s*bowl/i.test(raw)) return { label: 'Super Bowl', shortLabel: 'SB' }
    const fallback = ['', 'Wild Card Round', 'Divisional Round', 'Conference Championships', 'Super Bowl']
    const short = ['', 'WC', 'DIV', 'CONF', 'SB']
    return { label: fallback[week] ?? `Playoffs ${week}`, shortLabel: short[week] ?? `PO${week}` }
  }
  return { label: `Woche ${week}`, shortLabel: String(week) }
}

function normalizeCalendar(league: Raw): CalendarWeek[] {
  const out: CalendarWeek[] = []
  for (const section of Array.isArray(league?.calendar) ? league.calendar : []) {
    const seasonType = toNumber(section?.value)
    if (seasonType < 1 || seasonType > 3) continue
    for (const entry of Array.isArray(section?.entries) ? section.entries : []) {
      const week = toNumber(entry?.value)
      const { label, shortLabel } = weekLabels(seasonType, week, str(entry?.label))
      out.push({
        seasonType,
        week,
        label,
        shortLabel,
        startDate: str(entry?.startDate) ?? '',
        endDate: str(entry?.endDate) ?? '',
      })
    }
  }
  return out
}

export function normalizeScoreboard(raw: Raw): Scoreboard {
  const league = raw?.leagues?.[0]
  const games = (Array.isArray(raw?.events) ? raw.events : [])
    .map((e: Raw) => normalizeGame(e))
    .sort((a: Game, b: Game) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  return {
    season: toNumber(raw?.season?.year ?? league?.season?.year),
    seasonType: toNumber(raw?.season?.type ?? league?.season?.type?.type, 2),
    week: toNumber(raw?.week?.number, 1),
    calendar: normalizeCalendar(league),
    games,
    byeTeams: (Array.isArray(raw?.week?.teamsOnBye) ? raw.week.teamsOnBye : []).map(teamInfo),
  }
}

/* ------------------------------------------------------------------ */
/* Tabellen                                                             */
/* ------------------------------------------------------------------ */

function statMap(stats: Raw[]): Map<string, Raw> {
  const map = new Map<string, Raw>()
  for (const s of Array.isArray(stats) ? stats : []) {
    if (str(s?.name)) map.set(s.name, s)
    // Bilanz-Stats (Heim, Auswärts, Division, Conference) über ihren Typ adressieren
    if (str(s?.type) && !map.has(`type:${s.type}`)) map.set(`type:${s.type}`, s)
  }
  return map
}

function normalizeStandingsEntry(raw: Raw, divisionName: string, conferenceAbbr: 'AFC' | 'NFC'): StandingsEntry {
  const s = statMap(raw?.stats)
  const num = (name: string) => toNumber(s.get(name)?.value)
  const disp = (name: string) => str(s.get(name)?.displayValue) ?? str(s.get(name)?.summary) ?? ''
  const rec = (type: string) => str(s.get(`type:${type}`)?.summary) ?? str(s.get(`type:${type}`)?.displayValue) ?? '–'
  const wins = num('wins')
  const losses = num('losses')
  const ties = num('ties')
  const clincherCode = str(s.get('clincher')?.displayValue)
  const seedRaw = s.get('playoffSeed')?.value
  return {
    team: teamInfo(raw?.team),
    wins,
    losses,
    ties,
    winPct: num('winPercent'),
    winPctText: disp('winPercent') || '.000',
    pointsFor: num('pointsFor'),
    pointsAgainst: num('pointsAgainst'),
    diff: num('pointDifferential') || num('differential'),
    gamesBehind: disp('gamesBehind') || '–',
    streak: disp('streak') || '–',
    seed: typeof seedRaw === 'number' && seedRaw > 0 ? seedRaw : null,
    clincher: clincherCode ? { code: clincherCode, description: str(s.get('clincher')?.description) } : undefined,
    record: ties > 0 ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`,
    home: rec('home'),
    road: rec('road'),
    division: rec('vsdiv'),
    conference: rec('vsconf'),
    divisionRank: 0,
    divisionName,
    conferenceAbbr,
  }
}

function bySeedThenPct(a: StandingsEntry, b: StandingsEntry): number {
  if (a.seed !== null && b.seed !== null) return a.seed - b.seed
  if (a.seed !== null) return -1
  if (b.seed !== null) return 1
  return b.winPct - a.winPct || b.diff - a.diff
}

export function normalizeStandings(raw: Raw): Standings {
  const conferences: ConferenceStandings[] = []
  const byTeamId: Record<string, StandingsEntry> = {}

  for (const conf of Array.isArray(raw?.children) ? raw.children : []) {
    const abbr: 'AFC' | 'NFC' = str(conf?.abbreviation) === 'NFC' ? 'NFC' : 'AFC'
    const divisions: DivisionStandings[] = []
    for (const div of Array.isArray(conf?.children) ? conf.children : []) {
      const name = str(div?.name) ?? ''
      const entries = (Array.isArray(div?.standings?.entries) ? div.standings.entries : [])
        .map((e: Raw) => normalizeStandingsEntry(e, name, abbr))
        .sort(bySeedThenPct)
      entries.forEach((e: StandingsEntry, i: number) => {
        e.divisionRank = i + 1
        byTeamId[e.team.id] = e
      })
      divisions.push({
        id: str(div?.id) ?? name,
        name,
        shortName: name.replace(/^(AFC|NFC)\s+/, ''),
        conference: abbr,
        entries,
      })
    }
    const order = ['East', 'North', 'South', 'West']
    divisions.sort((a, b) => order.indexOf(a.shortName) - order.indexOf(b.shortName))
    conferences.push({
      abbr,
      name: str(conf?.name) ?? abbr,
      divisions,
      bySeed: divisions.flatMap((d) => d.entries).sort(bySeedThenPct),
    })
  }
  conferences.sort((a, b) => a.abbr.localeCompare(b.abbr))

  return { season: toNumber(raw?.season?.year), conferences, byTeamId }
}

/* ------------------------------------------------------------------ */
/* Leader & Team-Statistiken                                            */
/* ------------------------------------------------------------------ */

const LEADER_LABELS: Record<string, string> = {
  passingYards: 'Passing Yards',
  passingTouchdowns: 'Passing Touchdowns',
  quarterbackRating: 'Passer Rating',
  rushingYards: 'Rushing Yards',
  rushingTouchdowns: 'Rushing Touchdowns',
  receivingYards: 'Receiving Yards',
  receptions: 'Receptions',
  receivingTouchdowns: 'Receiving Touchdowns',
  totalTackles: 'Tackles',
  sacks: 'Sacks',
  interceptions: 'Interceptions',
  passesDefended: 'Pässe verteidigt',
  totalPoints: 'Punkte',
  totalTouchdowns: 'Touchdowns gesamt',
  kickoffYards: 'Kickoff Yards',
  puntYards: 'Punt Yards',
}

export function normalizeLeaders(raw: Raw): Leaders {
  const categories: LeaderCategory[] = (Array.isArray(raw?.leaders?.categories) ? raw.leaders.categories : []).map(
    (cat: Raw) => ({
      name: str(cat?.name) ?? '',
      label: LEADER_LABELS[cat?.name] ?? str(cat?.displayName) ?? '',
      abbr: str(cat?.abbreviation) ?? '',
      leaders: (Array.isArray(cat?.leaders) ? cat.leaders : []).map((l: Raw) => ({
        athleteId: str(l?.athlete?.id) ?? '',
        name: str(l?.athlete?.displayName) ?? '',
        shortName: str(l?.athlete?.shortName) ?? str(l?.athlete?.displayName) ?? '',
        headshot: str(l?.athlete?.headshot?.href),
        position: str(l?.athlete?.position?.abbreviation),
        jersey: str(l?.athlete?.jersey),
        teamId: str(l?.team?.id),
        value: toNumber(l?.value),
        displayValue: str(l?.displayValue) ?? '',
      })),
    }),
  )
  return {
    season: toNumber(raw?.requestedSeason?.year),
    seasonType: toNumber(raw?.requestedSeason?.type?.type, 2),
    currentSeasonType: toNumber(raw?.currentSeason?.type?.type, 2),
    categories: categories.filter((c) => c.leaders.length > 0),
  }
}

/** Welche Team-Statistiken gespeichert werden (Schlüssel "<kategorie>.<name>"). */
export const TEAM_STAT_KEYS = [
  'general.gamesPlayed',
  'passing.totalPoints',
  'passing.totalPointsPerGame',
  'passing.netTotalYards',
  'passing.netYardsPerGame',
  'passing.netPassingYardsPerGame',
  'passing.passingTouchdowns',
  'passing.interceptions',
  'passing.sacks',
  'passing.completionPct',
  'passing.QBRating',
  'passing.yardsPerPassAttempt',
  'rushing.rushingYardsPerGame',
  'rushing.yardsPerRushAttempt',
  'rushing.rushingTouchdowns',
  'miscellaneous.firstDowns',
  'miscellaneous.thirdDownConvPct',
  'miscellaneous.fourthDownConvPct',
  'miscellaneous.turnOverDifferential',
  'miscellaneous.totalTakeaways',
  'miscellaneous.totalGiveaways',
  'miscellaneous.totalPenaltyYards',
  'kicking.fieldGoalPct',
  'punting.netAvgPuntYards',
  'defensiveinterceptions.interceptions',
] as const

export type TeamStatKey = (typeof TEAM_STAT_KEYS)[number]

export function normalizeTeamStats(raw: Raw): TeamStats {
  const namesByCategory = new Map<string, string[]>()
  for (const cat of Array.isArray(raw?.categories) ? raw.categories : []) {
    namesByCategory.set(cat?.name, Array.isArray(cat?.names) ? cat.names : [])
  }
  const wanted = new Set<string>(TEAM_STAT_KEYS)

  const teams: TeamStatLine[] = (Array.isArray(raw?.teams) ? raw.teams : []).map((t: Raw) => {
    const own: Record<string, StatValue> = {}
    const opp: Record<string, StatValue> = {}
    for (const cat of Array.isArray(t?.categories) ? t.categories : []) {
      const names = namesByCategory.get(cat?.name) ?? []
      const target = /^opponent/i.test(str(cat?.displayName) ?? '') ? opp : own
      names.forEach((name, i) => {
        const key = `${cat.name}.${name}`
        if (!wanted.has(key) || key in target) return
        target[key] = {
          value: toNumber(cat.values?.[i]),
          display: str(cat.totals?.[i]) ?? String(cat.values?.[i] ?? '–'),
        }
      })
    }
    return {
      teamId: str(t?.team?.id) ?? '',
      gamesPlayed: own['general.gamesPlayed']?.value ?? 0,
      own,
      opp,
    }
  })

  return {
    season: toNumber(raw?.requestedSeason?.year),
    seasonType: toNumber(raw?.requestedSeason?.type?.type, 2),
    teams,
  }
}

/* ------------------------------------------------------------------ */
/* Spieldetails (Summary)                                               */
/* ------------------------------------------------------------------ */

const PLAYER_CATEGORY_LABELS: Record<string, string> = {
  passing: 'Passing',
  rushing: 'Rushing',
  receiving: 'Receiving',
  fumbles: 'Fumbles',
  defensive: 'Defense',
  interceptions: 'Interceptions',
  kickReturns: 'Kick Returns',
  puntReturns: 'Punt Returns',
  kicking: 'Kicking',
  punting: 'Punting',
}

const TEAM_STAT_LABELS: Record<string, string> = {
  firstDowns: 'First Downs',
  firstDownsPassing: 'First Downs (Pass)',
  firstDownsRushing: 'First Downs (Lauf)',
  firstDownsPenalty: 'First Downs (Strafe)',
  thirdDownEff: '3rd-Down-Effizienz',
  fourthDownEff: '4th-Down-Effizienz',
  totalOffensivePlays: 'Spielzüge',
  totalYards: 'Total Yards',
  yardsPerPlay: 'Yards pro Spielzug',
  totalDrives: 'Drives',
  netPassingYards: 'Passing Yards',
  completionAttempts: 'Comp/Att',
  yardsPerPass: 'Yards pro Pass',
  interceptions: 'Interceptions',
  sacksYardsLost: 'Sacks – Yards',
  rushingYards: 'Rushing Yards',
  rushingAttempts: 'Rushing-Versuche',
  yardsPerRushAttempt: 'Yards pro Lauf',
  redZoneAttempts: 'Red Zone (TD/Versuche)',
  totalPenaltiesYards: 'Strafen – Yards',
  turnovers: 'Turnover',
  fumblesLost: 'Verlorene Fumbles',
  defensiveTouchdowns: 'Defense/ST-Touchdowns',
  possessionTime: 'Ballbesitz',
}

function normalizePlayerStats(raw: Raw): PlayerStatCategory[] {
  return (Array.isArray(raw?.statistics) ? raw.statistics : [])
    .map((cat: Raw) => {
      // Spalten über `labels` lesen, nicht über `keys`: während eines laufenden Spiels
      // liefert ESPN bei Passing einen Key mehr als Labels/Werte (QBR fehlt bis zum Ende).
      const columns: string[] = Array.isArray(cat?.labels) ? cat.labels.map((l: unknown) => String(l)) : []
      return {
        name: str(cat?.name) ?? '',
        label: PLAYER_CATEGORY_LABELS[cat?.name] ?? str(cat?.text) ?? str(cat?.name) ?? '',
        columns,
        athletes: (Array.isArray(cat?.athletes) ? cat.athletes : []).map((a: Raw) => ({
          id: str(a?.athlete?.id) ?? '',
          name: str(a?.athlete?.displayName) ?? '',
          stats: (Array.isArray(a?.stats) ? a.stats : []).slice(0, columns.length).map((s: unknown) => String(s)),
        })),
        totals: Array.isArray(cat?.totals) ? cat.totals.slice(0, columns.length).map((s: unknown) => String(s)) : undefined,
      }
    })
    .filter((c: PlayerStatCategory) => c.athletes.length > 0)
}

export function normalizeSummary(raw: Raw): GameSummary {
  const headerComp = raw?.header?.competitions?.[0] ?? {}
  // Die Summary trennt Header und Spielinfos – für normalizeGame zusammenführen
  const comp: Raw = {
    ...headerComp,
    venue: raw?.gameInfo?.venue ?? headerComp.venue,
    odds: raw?.pickcenter ?? raw?.odds ?? headerComp.odds,
    situation: raw?.situation ?? headerComp.situation,
    notes: headerComp.notes,
  }
  const game = normalizeGame(
    { id: raw?.header?.id, season: raw?.header?.season, week: raw?.header?.week, weather: raw?.gameInfo?.weather },
    comp,
  )

  // Team-Stats paarweise (Gast/Heim)
  const teamsRaw: Raw[] = Array.isArray(raw?.boxscore?.teams) ? raw.boxscore.teams : []
  const awayTeam = teamsRaw.find((t) => t?.homeAway === 'away') ?? teamsRaw[0]
  const homeTeam = teamsRaw.find((t) => t?.homeAway === 'home') ?? teamsRaw[1]
  const homeStats = new Map<string, Raw>()
  for (const s of Array.isArray(homeTeam?.statistics) ? homeTeam.statistics : []) {
    if (!homeStats.has(s?.name)) homeStats.set(s?.name, s)
  }
  const seen = new Set<string>()
  const teamStats: TeamStatRow[] = []
  for (const s of Array.isArray(awayTeam?.statistics) ? awayTeam.statistics : []) {
    const name = str(s?.name)
    if (!name || seen.has(name)) continue
    seen.add(name)
    teamStats.push({
      name,
      label: TEAM_STAT_LABELS[name] ?? str(s?.label) ?? name,
      away: str(s?.displayValue) ?? '–',
      home: str(homeStats.get(name)?.displayValue) ?? '–',
    })
  }

  const playerStats = (Array.isArray(raw?.boxscore?.players) ? raw.boxscore.players : []).map((p: Raw) => ({
    teamId: str(p?.team?.id) ?? '',
    categories: normalizePlayerStats(p),
  }))

  const scoringPlays: ScoringPlay[] = (Array.isArray(raw?.scoringPlays) ? raw.scoringPlays : []).map((p: Raw) => ({
    id: str(p?.id) ?? '',
    period: toNumber(p?.period?.number),
    clock: str(p?.clock?.displayValue) ?? '',
    teamId: str(p?.team?.id),
    type: str(p?.scoringType?.abbreviation) ?? str(p?.type?.abbreviation) ?? '',
    text: str(p?.text) ?? '',
    awayScore: toNumber(p?.awayScore),
    homeScore: toNumber(p?.homeScore),
  }))

  const drivesRaw: Raw[] = [
    ...(Array.isArray(raw?.drives?.previous) ? raw.drives.previous : []),
    ...(raw?.drives?.current ? [raw.drives.current] : []),
  ]
  const seenDrives = new Set<string>()
  const drives: Drive[] = []
  for (const d of drivesRaw) {
    const id = str(d?.id) ?? String(drives.length)
    if (seenDrives.has(id)) continue
    seenDrives.add(id)
    drives.push({
      id,
      teamId: str(d?.team?.id),
      description: str(d?.description) ?? '',
      result: str(d?.displayResult) ?? str(d?.result) ?? '',
      isScore: d?.isScore === true,
      yards: toNumber(d?.yards),
      plays: toNumber(d?.offensivePlays),
      startPeriod: d?.start?.period?.number ? toNumber(d.start.period.number) : undefined,
      startClock: str(d?.start?.clock?.displayValue),
      timeElapsed: str(d?.timeElapsed?.displayValue),
    })
  }

  // Letzte Spielzüge (nur live sinnvoll): aus dem aktuellen Drive
  const currentPlays: Raw[] = Array.isArray(raw?.drives?.current?.plays) ? raw.drives.current.plays : []
  const lastPlays = currentPlays
    .slice(-4)
    .reverse()
    .map((p) => str(p?.text))
    .filter((t): t is string => Boolean(t))

  const leaders = (Array.isArray(raw?.leaders) ? raw.leaders : []).map((l: Raw) => ({
    teamId: str(l?.team?.id) ?? '',
    leaders: normalizeGameLeaders(l?.leaders),
  }))

  const winProbability = (Array.isArray(raw?.winprobability) ? raw.winprobability : [])
    .filter((w: Raw) => typeof w?.homeWinPercentage === 'number')
    .map((w: Raw) => ({ playId: str(w.playId) ?? '', homeWinPct: w.homeWinPercentage }))

  const injuries = (Array.isArray(raw?.injuries) ? raw.injuries : []).map((t: Raw) => ({
    teamId: str(t?.team?.id) ?? '',
    players: (Array.isArray(t?.injuries) ? t.injuries : [])
      .map((i: Raw) => ({
        id: str(i?.athlete?.id) ?? '',
        name: str(i?.athlete?.displayName) ?? '',
        position: str(i?.athlete?.position?.abbreviation),
        status: str(i?.status) ?? str(i?.type?.description) ?? '',
        detail: str(i?.details?.type) ?? str(i?.details?.detail),
      }))
      .filter((p: { name: string }) => p.name),
  }))

  return {
    game,
    teamStats,
    playerStats,
    scoringPlays,
    drives,
    leaders,
    winProbability,
    attendance: raw?.gameInfo?.attendance ? toNumber(raw.gameInfo.attendance) : undefined,
    injuries,
    lastPlays,
  }
}

/* ------------------------------------------------------------------ */
/* Team: Spielplan, Kader                                               */
/* ------------------------------------------------------------------ */

export function normalizeSchedule(raw: Raw, teamId: string): TeamSchedule {
  const games: ScheduleGame[] = []
  for (const event of Array.isArray(raw?.events) ? raw.events : []) {
    const comp = event?.competitions?.[0]
    if (!comp) continue
    const state = gameState(comp.status)
    const competitors: Raw[] = Array.isArray(comp.competitors) ? comp.competitors : []
    const me = competitors.find((c) => str(c?.team?.id) === teamId || str(c?.id) === teamId)
    const opp = competitors.find((c) => c !== me)
    if (!me || !opp) continue
    const teamScore = state === 'pre' ? null : toNumber(me.score?.value ?? me.score, NaN)
    const opponentScore = state === 'pre' ? null : toNumber(opp.score?.value ?? opp.score, NaN)
    const validScores = teamScore !== null && opponentScore !== null && !Number.isNaN(teamScore) && !Number.isNaN(opponentScore)
    let result: ScheduleGame['result']
    if (state === 'post' && validScores) {
      result = teamScore > opponentScore ? 'W' : teamScore < opponentScore ? 'L' : 'T'
    }
    const seasonType = toNumber(event?.seasonType?.type ?? event?.seasonType?.id ?? event?.season?.type, 2)
    const week = event?.week?.number ? toNumber(event.week.number) : undefined
    const broadcasts: string[] = []
    for (const b of Array.isArray(comp.broadcasts) ? comp.broadcasts : []) {
      const name = str(b?.media?.shortName) ?? (Array.isArray(b?.names) ? str(b.names[0]) : undefined)
      if (name && !broadcasts.includes(name)) broadcasts.push(name)
    }
    games.push({
      id: str(event?.id) ?? '',
      date: str(comp.date) ?? str(event?.date) ?? '',
      timeValid: (comp.timeValid ?? event?.timeValid) !== false,
      week,
      weekLabel: week !== undefined ? weekLabels(seasonType, week, str(event?.week?.text)).label : undefined,
      seasonType,
      state,
      statusDetail: str(comp.status?.type?.shortDetail) ?? '',
      isHome: me.homeAway === 'home',
      opponent: teamInfo(opp.team),
      teamScore: validScores ? teamScore : null,
      opponentScore: validScores ? opponentScore : null,
      result,
      broadcasts,
      note: Array.isArray(comp.notes) ? str(comp.notes[0]?.headline) : undefined,
    })
  }
  games.sort((a, b) => a.date.localeCompare(b.date))
  return {
    season: toNumber(raw?.season?.year ?? raw?.requestedSeason?.year),
    teamId,
    recordSummary: str(raw?.team?.recordSummary),
    standingSummary: str(raw?.team?.standingSummary),
    byeWeek: raw?.byeWeek ? toNumber(raw.byeWeek) : undefined,
    games,
  }
}

const ROSTER_GROUP_LABELS: Record<string, string> = {
  offense: 'Offense',
  defense: 'Defense',
  specialTeam: 'Special Teams',
  injuredReserveOrOut: 'Injured Reserve / Out',
  suspended: 'Gesperrt',
  practiceSquad: 'Practice Squad',
}

export function normalizeRoster(raw: Raw, teamId: string): Roster {
  const groups: RosterGroup[] = (Array.isArray(raw?.athletes) ? raw.athletes : [])
    .map((g: Raw) => ({
      key: str(g?.position) ?? '',
      label: ROSTER_GROUP_LABELS[g?.position] ?? str(g?.position) ?? '',
      players: (Array.isArray(g?.items) ? g.items : []).map(
        (a: Raw): RosterPlayer => ({
          id: str(a?.id) ?? '',
          name: str(a?.displayName) ?? str(a?.fullName) ?? '',
          jersey: str(a?.jersey),
          position: str(a?.position?.abbreviation) ?? '',
          positionName: str(a?.position?.displayName),
          age: typeof a?.age === 'number' ? a.age : undefined,
          height: str(a?.displayHeight),
          weight: str(a?.displayWeight),
          experience: typeof a?.experience?.years === 'number' ? a.experience.years : undefined,
          college: str(a?.college?.name) ?? str(a?.college?.shortName),
          headshot: str(a?.headshot?.href),
          status: str(a?.status?.name),
          injury: Array.isArray(a?.injuries) ? str(a.injuries[0]?.status) : undefined,
        }),
      ),
    }))
    .filter((g: RosterGroup) => g.players.length > 0)

  const coach = Array.isArray(raw?.coach) ? raw.coach[0] : undefined
  return {
    teamId,
    coach: coach ? [str(coach.firstName), str(coach.lastName)].filter(Boolean).join(' ') : undefined,
    groups,
  }
}

/* ------------------------------------------------------------------ */
/* News                                                                 */
/* ------------------------------------------------------------------ */

export function normalizeNews(raw: Raw): NewsArticle[] {
  return (Array.isArray(raw?.articles) ? raw.articles : [])
    .map((a: Raw, i: number) => {
      const image = Array.isArray(a?.images) ? a.images.find((im: Raw) => str(im?.url)) : undefined
      return {
        id: str(a?.id) ?? str(a?.nowId) ?? `news-${i}`,
        headline: str(a?.headline) ?? '',
        description: str(a?.description),
        published: str(a?.published) ?? str(a?.lastModified) ?? '',
        type: str(a?.type) ?? 'Story',
        image: str(image?.url),
        imageAlt: str(image?.alt) ?? str(image?.caption),
        url: str(a?.links?.web?.href) ?? str(a?.links?.mobile?.href),
        premium: a?.premium === true,
      }
    })
    .filter((a: NewsArticle) => a.headline)
}
