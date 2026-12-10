/**
 * App-interne, bereinigte Datenmodelle. Die rohen ESPN-Antworten werden in
 * src/api/normalize.ts in diese Strukturen überführt. So bleibt die UI unabhängig
 * vom (inoffiziellen, teils inkonsistenten) ESPN-Schema und der persistierte
 * Cache bleibt klein.
 */

export type GameState = 'pre' | 'in' | 'post'

export interface TeamInfo {
  id: string
  abbr: string
  /** z. B. "Chiefs" */
  name: string
  /** z. B. "Kansas City Chiefs" */
  displayName: string
  shortName: string
  location: string
  color: string
  altColor: string
  logo?: string
  logoDark?: string
}

export interface Competitor {
  team: TeamInfo
  homeAway: 'home' | 'away'
  score: number | null
  winner: boolean
  record?: string
  linescores: number[]
  timeouts?: number
}

export interface GameSituation {
  possessionTeamId?: string
  downDistance?: string
  shortDownDistance?: string
  possessionText?: string
  isRedZone: boolean
  lastPlay?: string
  homeWinPct?: number
}

export interface GameLeader {
  category: string
  label: string
  athleteId: string
  name: string
  shortName: string
  headshot?: string
  position?: string
  teamId?: string
  value: string
}

export interface GameStatus {
  name: string
  detail: string
  shortDetail: string
  period: number
  clock: string
  completed: boolean
}

export interface Game {
  id: string
  date: string
  /** false, wenn die Anstoßzeit noch nicht feststeht (TBD) */
  timeValid: boolean
  state: GameState
  status: GameStatus
  away: Competitor
  home: Competitor
  venue?: { name: string; city?: string; state?: string; indoor?: boolean }
  broadcasts: string[]
  odds?: { details: string; overUnder?: number; provider?: string }
  situation?: GameSituation
  headline?: string
  /** z. B. "AFC Wild Card Playoffs" oder "NFL London Game" */
  note?: string
  neutralSite: boolean
  weather?: { text: string; temperature?: number }
  leaders: GameLeader[]
  season?: number
  seasonType?: number
  week?: number
}

export interface CalendarWeek {
  seasonType: number
  week: number
  label: string
  shortLabel: string
  startDate: string
  endDate: string
}

export interface Scoreboard {
  season: number
  seasonType: number
  week: number
  calendar: CalendarWeek[]
  games: Game[]
  byeTeams: TeamInfo[]
}

/* ------------------------------------------------------------------ */
/* Standings                                                           */
/* ------------------------------------------------------------------ */

export interface StandingsEntry {
  team: TeamInfo
  wins: number
  losses: number
  ties: number
  winPct: number
  winPctText: string
  pointsFor: number
  pointsAgainst: number
  diff: number
  gamesBehind: string
  streak: string
  seed: number | null
  clincher?: { code: string; description?: string }
  record: string
  home: string
  road: string
  division: string
  conference: string
  /** Platz innerhalb der Division (1–4) */
  divisionRank: number
  divisionName: string
  conferenceAbbr: 'AFC' | 'NFC'
}

export interface DivisionStandings {
  id: string
  /** z. B. "AFC East" */
  name: string
  /** z. B. "East" */
  shortName: string
  conference: 'AFC' | 'NFC'
  entries: StandingsEntry[]
}

export interface ConferenceStandings {
  abbr: 'AFC' | 'NFC'
  name: string
  divisions: DivisionStandings[]
  /** Alle 16 Teams nach Playoff-Seed sortiert */
  bySeed: StandingsEntry[]
}

export interface Standings {
  season: number
  conferences: ConferenceStandings[]
  byTeamId: Record<string, StandingsEntry>
}

/* ------------------------------------------------------------------ */
/* Statistiken                                                          */
/* ------------------------------------------------------------------ */

export interface LeaderEntry {
  athleteId: string
  name: string
  shortName: string
  headshot?: string
  position?: string
  jersey?: string
  teamId?: string
  value: number
  displayValue: string
}

export interface LeaderCategory {
  name: string
  label: string
  abbr: string
  leaders: LeaderEntry[]
}

export interface Leaders {
  season: number
  seasonType: number
  currentSeasonType: number
  categories: LeaderCategory[]
}

export interface StatValue {
  value: number
  display: string
}

export interface TeamStatLine {
  teamId: string
  gamesPlayed: number
  /** Schlüssel: "<kategorie>.<name>", z. B. "passing.netYardsPerGame" */
  own: Record<string, StatValue>
  opp: Record<string, StatValue>
}

export interface TeamStats {
  season: number
  seasonType: number
  teams: TeamStatLine[]
}

/* ------------------------------------------------------------------ */
/* Advanced Stats (nflverse)                                           */
/* ------------------------------------------------------------------ */

/**
 * Effizienz einer Seite: bei der Offense die eigenen Plays, bei der Defense die der
 * Gegner. EPA in Punkten pro Play, alle Quoten (auch CPOE und PROE) als Anteil 0–1.
 * Fehlende Werte sind `undefined` – unbekannt ist nicht 0.
 */
export interface AdvancedSideStats {
  /** Dropbacks und Läufe – die Basis für EPA und Success Rate */
  plays: number
  epa?: number
  sr?: number
  dropbacks: number
  passEpa?: number
  passSr?: number
  rushes: number
  rushEpa?: number
  rushSr?: number
  explosive?: number
  cpoe?: number
  rzDrives: number
  rzTd?: number
  sackRate?: number
  /** Pass Rate over Expected – nur Offense */
  proe?: number
  /** Pressures pro Dropback (Pro Football Reference) */
  pressureRate?: number
  /** Anteil der Pressures, die in einem Sack enden (Pro Football Reference) */
  sacksPerPressure?: number
  /** Sekunden vom Snap bis zum Wurf (Next Gen Stats) – nur Offense */
  timeToThrow?: number

  /* Tendenzen aus dem FTN-Charting – fehlen, wenn die Datei keine enthält */
  /** EPA-Plays mit FTN-Charting */
  charted?: number
  // nur Offense
  paRate?: number
  paEpa?: number
  noPaEpa?: number
  motionRate?: number
  underCenterRate?: number
  noHuddleRate?: number
  screenRate?: number
  rpoRate?: number
  // nur Defense
  blitzRate?: number
  blitzEpa?: number
  noBlitzEpa?: number
  avgRushers?: number
  boxRate?: number
}

export interface AdvancedTeamStats {
  teamId: string
  games: number
  off: AdvancedSideStats
  def: AdvancedSideStats
}

export interface AdvancedSeasonStats {
  /** 2 = Regular Season, 3 = Playoffs (wie bei ESPN) */
  seasonType: number
  /** letzte enthaltene Woche (Playoffs zählen bei nflverse ab Woche 19) */
  throughWeek: number
  games: number
  /** Spiele mit FTN-Charting – fehlt, wenn die Datei keine Tendenzen enthält */
  ftnGames?: number
  /** Spiele mit Pressures von Pro Football Reference – fehlt, wenn die Datei keine enthält */
  pressureGames?: number
  teams: AdvancedTeamStats[]
}

export interface AdvancedStats {
  season: number
  generatedAt?: string
  /** Stand der Play-by-Play-Daten bei nflverse */
  sourceUpdatedAt?: string
  /** Stand des FTN-Chartings bei nflverse */
  ftnUpdatedAt?: string
  seasonTypes: AdvancedSeasonStats[]
}

/** Advanced Stats eines Teams in einem Spiel: die Offense, von der Defense nur die Blitz-Quote */
export interface GameAdvancedTeam {
  teamId: string
  off: AdvancedSideStats
  /** Alles andere zur Defense steht bei der Offense des Gegners */
  def: Pick<AdvancedSideStats, 'blitzRate'>
}

export interface GameAdvancedStats {
  /** nflverse-Spiel-ID, z. B. "2026_13_DAL_SEA" */
  id: string
  away: GameAdvancedTeam
  home: GameAdvancedTeam
}

/** Advanced Stats pro Spiel einer Saison (data/game-stats.json) */
export interface AdvancedGameStats {
  season: number
  generatedAt?: string
  sourceUpdatedAt?: string
  /** Schlüssel: Saisonteil, Gast- und Heimteam (ESPN-IDs), z. B. "2-6-26" */
  games: Record<string, GameAdvancedStats>
}

/** Spieler in den Spielerwerten eines Spiels – `id` ist die ESPN-ID (Link zur Spielerseite) */
export interface GamePlayerBase {
  id?: string
  name: string
}

/** Passing: Dropbacks (Pässe, Sacks, Scrambles) mit QB-EPA */
export interface GamePasser extends GamePlayerBase {
  dropbacks: number
  epa?: number
  epaTotal?: number
  sr?: number
  cpoe?: number
  pressureRate?: number
  timeToThrow?: number
}

/** Laufspiel: Läufe ohne Scrambles und Kneels; `long` = Läufe ab 10 Yards */
export interface GameRusher extends GamePlayerBase {
  rushes: number
  epa?: number
  epaTotal?: number
  sr?: number
  long: number
}

/** Passempfang: Targets mit EPA, Anteil an den Targets des Teams, aDOT und Yards nach dem Catch */
export interface GameReceiver extends GamePlayerBase {
  targets: number
  share?: number
  adot?: number
  yac: number
  epa?: number
  epaTotal?: number
  sr?: number
}

/** Pass Rush laut Pro Football Reference (Sacks auch halb) */
export interface GamePassRusher extends GamePlayerBase {
  pressures: number
  sacks: number
  hurries: number
  hits: number
}

export interface GamePlayerTeam {
  teamId: string
  passing: GamePasser[]
  rushing: GameRusher[]
  receiving: GameReceiver[]
  passRush: GamePassRusher[]
}

/** Spielerwerte eines Spiels (eine Datei pro Spiel) */
export interface GamePlayerStats {
  season: number
  id: string
  away: GamePlayerTeam
  home: GamePlayerTeam
}

/* ------------------------------------------------------------------ */
/* Spieldetails                                                         */
/* ------------------------------------------------------------------ */

export interface TeamStatRow {
  name: string
  label: string
  away: string
  home: string
}

export interface PlayerStatCategory {
  name: string
  label: string
  columns: string[]
  athletes: { id: string; name: string; stats: string[] }[]
  totals?: string[]
}

export interface ScoringPlay {
  id: string
  period: number
  clock: string
  teamId?: string
  type: string
  text: string
  awayScore: number
  homeScore: number
}

export interface Drive {
  id: string
  teamId?: string
  description: string
  result: string
  isScore: boolean
  yards: number
  plays: number
  startPeriod?: number
  startClock?: string
  timeElapsed?: string
}

export interface WinProbabilityPoint {
  playId: string
  homeWinPct: number
}

export interface GameSummary {
  game: Game
  teamStats: TeamStatRow[]
  playerStats: { teamId: string; categories: PlayerStatCategory[] }[]
  scoringPlays: ScoringPlay[]
  drives: Drive[]
  leaders: { teamId: string; leaders: GameLeader[] }[]
  winProbability: WinProbabilityPoint[]
  attendance?: number
  injuries: { teamId: string; players: { id: string; name: string; position?: string; status: string; detail?: string }[] }[]
  lastPlays: string[]
}

/* ------------------------------------------------------------------ */
/* Teams                                                                */
/* ------------------------------------------------------------------ */

export interface ScheduleGame {
  id: string
  date: string
  timeValid: boolean
  week?: number
  weekLabel?: string
  seasonType: number
  state: GameState
  statusDetail: string
  isHome: boolean
  opponent: TeamInfo
  teamScore: number | null
  opponentScore: number | null
  result?: 'W' | 'L' | 'T'
  broadcasts: string[]
  note?: string
}

export interface TeamSchedule {
  season: number
  teamId: string
  recordSummary?: string
  standingSummary?: string
  byeWeek?: number
  games: ScheduleGame[]
}

export interface RosterPlayer {
  id: string
  name: string
  jersey?: string
  position: string
  positionName?: string
  age?: number
  height?: string
  weight?: string
  experience?: number
  college?: string
  headshot?: string
  status?: string
  injury?: string
}

export interface RosterGroup {
  key: string
  label: string
  players: RosterPlayer[]
}

export interface Roster {
  teamId: string
  coach?: string
  groups: RosterGroup[]
}

export interface NewsArticle {
  id: string
  headline: string
  description?: string
  published: string
  type: string
  image?: string
  imageAlt?: string
  url?: string
  premium: boolean
}
