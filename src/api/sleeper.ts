/**
 * Client + Normalisierung für die öffentliche Sleeper-API (https://docs.sleeper.com/).
 *
 * Sleeper ergänzt ESPN um fantasy-relevante Daten: Fantasy-Punkte (PPR/Half/Std),
 * Positions-Rankings, Snap-Anteile, Targets, Spieler-Gamelogs und Waiver-Trends.
 * Kein API-Key, `access-control-allow-origin: *` auf allen Endpunkten (auch den
 * undokumentierten `/stats/…`-Routen an der API-Wurzel).
 *
 * Erkenntnisse aus friewerts/ff-gameday (CLAUDE.md):
 * - Der einzige abweichende Team-Code ist Sleepers `WAS` = ESPNs `WSH`.
 * - 404 heißt bei Sleeper "nichts da" (leerer Wert), alles andere ≠ 2xx ist ein Fehler.
 */
import type { TeamInfo } from './types'
import { teamByAbbr } from '../lib/teams'

const ROOT = 'https://api.sleeper.app'

export type FantasyPosition = 'QB' | 'RB' | 'WR' | 'TE' | 'K' | 'DEF'
export type ScoringFormat = 'ppr' | 'half_ppr' | 'std'
export const FANTASY_POSITIONS: FantasyPosition[] = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF']

export class SleeperError extends Error {
  readonly status: number
  constructor(status: number, url: string) {
    super(`Sleeper-API antwortete mit HTTP ${status} (${url})`)
    this.name = 'SleeperError'
    this.status = status
  }
}

async function getJson<T>(url: string, notFound: T, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (res.status === 404) return notFound
  if (!res.ok) throw new SleeperError(res.status, url)
  return (await res.json()) as T
}

/* eslint-disable @typescript-eslint/no-explicit-any -- Rohdaten der Sleeper-API sind untypisiert */
type Raw = any

/* ------------------------------------------------------------------ */
/* Teams                                                                */
/* ------------------------------------------------------------------ */

/** Sleeper-Teamcode → ESPN-Teamcode */
export function toEspnAbbr(sleeperAbbr: string | null | undefined): string | undefined {
  if (!sleeperAbbr) return undefined
  const upper = sleeperAbbr.toUpperCase()
  return upper === 'WAS' ? 'WSH' : upper
}

/** ESPN-Teamcode → Sleeper-Teamcode */
export function toSleeperAbbr(espnAbbr: string): string {
  const upper = espnAbbr.toUpperCase()
  return upper === 'WSH' ? 'WAS' : upper
}

export function sleeperTeam(sleeperAbbr: string | null | undefined): TeamInfo | undefined {
  const meta = teamByAbbr(toEspnAbbr(sleeperAbbr))
  if (!meta) return undefined
  return {
    id: meta.id,
    abbr: meta.abbr,
    name: meta.name,
    displayName: meta.displayName,
    shortName: meta.shortName,
    location: meta.location,
    color: meta.color,
    altColor: meta.altColor,
    logo: meta.logo,
    logoDark: meta.logoDark,
  }
}

export function sleeperHeadshot(playerId: string): string | undefined {
  // Team-Defenses haben als ID ihr Kürzel und kein Spielerfoto
  if (!/^\d+$/.test(playerId)) return undefined
  return `https://sleepercdn.com/content/nfl/players/thumb/${playerId}.jpg`
}

/* ------------------------------------------------------------------ */
/* NFL-Status                                                           */
/* ------------------------------------------------------------------ */

export interface SleeperState {
  season: number
  previousSeason: number
  week: number
  displayWeek: number
  /** "pre" | "regular" | "post" | "off" */
  seasonType: string
  /** Die Saison, deren Statistiken gerade sinnvoll sind (in der Offseason die vergangene) */
  statsSeason: number
}

export async function fetchSleeperState(signal?: AbortSignal): Promise<SleeperState> {
  const raw = await getJson<Raw>(`${ROOT}/v1/state/nfl`, null, signal)
  if (!raw) throw new SleeperError(404, '/v1/state/nfl')
  const season = Number(raw.season) || new Date().getFullYear()
  const previousSeason = Number(raw.previous_season) || season - 1
  const seasonType = String(raw.season_type ?? 'regular')
  const hasScores = raw.season_has_scores !== false
  return {
    season,
    previousSeason,
    week: Number(raw.week) || 1,
    displayWeek: Number(raw.display_week ?? raw.week) || 1,
    seasonType,
    statsSeason: seasonType === 'off' || (seasonType === 'pre' && !hasScores) ? previousSeason : season,
  }
}

/* ------------------------------------------------------------------ */
/* Fantasy-Statistiken                                                  */
/* ------------------------------------------------------------------ */

/** Welche Stat-Schlüssel je Position gespeichert werden (hält den Cache klein). */
export const FANTASY_STAT_KEYS: Record<FantasyPosition, string[]> = {
  QB: ['pass_cmp', 'pass_att', 'pass_yd', 'pass_td', 'pass_int', 'pass_rtg', 'cmp_pct', 'pass_sack', 'rush_att', 'rush_yd', 'rush_td', 'fum_lost', 'off_snp', 'tm_off_snp'],
  RB: ['rush_att', 'rush_yd', 'rush_ypa', 'rush_td', 'rush_rz_att', 'rec_tgt', 'rec', 'rec_yd', 'rec_td', 'fum_lost', 'off_snp', 'tm_off_snp'],
  WR: ['rec_tgt', 'rec', 'rec_yd', 'rec_ypr', 'rec_td', 'rec_lng', 'rec_rz_tgt', 'rec_air_yd', 'rush_yd', 'off_snp', 'tm_off_snp'],
  TE: ['rec_tgt', 'rec', 'rec_yd', 'rec_ypr', 'rec_td', 'rec_lng', 'rec_rz_tgt', 'rec_air_yd', 'off_snp', 'tm_off_snp'],
  K: ['fgm', 'fga', 'fgm_pct', 'fgm_lng', 'fgm_50p', 'xpm', 'xpa'],
  DEF: ['sack', 'int', 'fum_rec', 'def_td', 'def_st_td', 'safe', 'pts_allow', 'yds_allow', 'blk_kick'],
}

export interface FantasyPlayerRow {
  playerId: string
  name: string
  position: FantasyPosition
  team?: string
  injuryStatus?: string
  gp: number
  pts: Record<ScoringFormat, number>
  posRank: Partial<Record<ScoringFormat, number>>
  stats: Record<string, number>
  opponent?: string
}

function num(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : 0
}

/** Sleeper vergibt Platzhalter-Ränge (999, 4995 …) an Spieler ohne Punkte */
function rank(value: unknown): number | undefined {
  const n = num(value)
  return n > 0 && n < 900 ? n : undefined
}

function playerName(row: Raw, position: FantasyPosition): string {
  const p = row?.player ?? {}
  if (position === 'DEF') {
    const team = sleeperTeam(row?.team ?? p.team)
    return team?.displayName ?? [p.first_name, p.last_name].filter(Boolean).join(' ')
  }
  return [p.first_name, p.last_name].filter(Boolean).join(' ') || String(row?.player_id ?? '')
}

export function normalizeFantasyRows(raw: Raw, position: FantasyPosition): FantasyPlayerRow[] {
  const keys = FANTASY_STAT_KEYS[position]
  const rows: FantasyPlayerRow[] = []
  for (const r of Array.isArray(raw) ? raw : []) {
    const s = r?.stats
    if (!s || typeof s !== 'object') continue
    const gp = num(s.gp)
    const hasPoints = s.pts_ppr !== undefined && s.pts_ppr !== null
    // Zeilen ohne Einsatz (nur `gms_active` und Platzhalter-Ränge wie 4995) auslassen
    if (gp <= 0 && !hasPoints) continue
    const stats: Record<string, number> = {}
    for (const k of keys) if (s[k] !== undefined && s[k] !== null) stats[k] = num(s[k])
    rows.push({
      playerId: String(r.player_id),
      name: playerName(r, position),
      position,
      team: toEspnAbbr(r.team ?? r.player?.team),
      injuryStatus: r.player?.injury_status ?? undefined,
      gp,
      pts: { ppr: num(s.pts_ppr), half_ppr: num(s.pts_half_ppr), std: num(s.pts_std) },
      posRank: {
        ppr: rank(s.pos_rank_ppr),
        half_ppr: rank(s.pos_rank_half_ppr),
        std: rank(s.pos_rank_std),
      },
      stats,
      opponent: toEspnAbbr(r.opponent),
    })
  }
  return rows.sort((a, b) => b.pts.ppr - a.pts.ppr)
}

/** Saison-Statistiken einer Position (z. B. alle WR), sortiert nach PPR-Punkten. */
export async function fetchFantasySeason(
  season: number,
  position: FantasyPosition,
  seasonType = 'regular',
  signal?: AbortSignal,
): Promise<FantasyPlayerRow[]> {
  const url = `${ROOT}/stats/nfl/${season}?season_type=${seasonType}&position[]=${position}&order_by=pts_ppr`
  return normalizeFantasyRows(await getJson<Raw>(url, [], signal), position)
}

/** Statistiken einer Woche für eine oder mehrere Positionen. */
export async function fetchFantasyWeek(
  season: number,
  week: number,
  positions: FantasyPosition[],
  seasonType = 'regular',
  signal?: AbortSignal,
): Promise<FantasyPlayerRow[]> {
  const pos = positions.map((p) => `position[]=${p}`).join('&')
  const url = `${ROOT}/stats/nfl/${season}/${week}?season_type=${seasonType}&${pos}&order_by=pts_ppr`
  const raw = await getJson<Raw>(url, [], signal)
  const list: Raw[] = Array.isArray(raw) ? raw : []
  // Position je Zeile bestimmen, damit eine gemischte Antwort korrekt normalisiert wird
  return positions
    .flatMap((p) =>
      normalizeFantasyRows(
        list.filter((r) => (r?.player?.position ?? r?.player?.fantasy_positions?.[0]) === p),
        p,
      ),
    )
    .sort((a, b) => b.pts.ppr - a.pts.ppr)
}

/* ------------------------------------------------------------------ */
/* Einzelner Spieler                                                    */
/* ------------------------------------------------------------------ */

export interface SleeperPlayer {
  playerId: string
  name: string
  firstName?: string
  lastName?: string
  position?: string
  team?: string
  number?: number
  age?: number
  /** Größe in cm */
  heightCm?: number
  /** Gewicht in kg */
  weightKg?: number
  heightImperial?: string
  weightLbs?: number
  college?: string
  yearsExp?: number
  birthDate?: string
  status?: string
  injuryStatus?: string
  injuryBodyPart?: string
  injuryNotes?: string
  practice?: string
  depthChartPosition?: string
  depthChartOrder?: number
  espnId?: string
}

export async function fetchSleeperPlayer(playerId: string, signal?: AbortSignal): Promise<SleeperPlayer | null> {
  const p = await getJson<Raw>(`${ROOT}/v1/players/nfl/${encodeURIComponent(playerId)}`, null, signal)
  if (!p || typeof p !== 'object') return null
  const inches = num(p.height)
  const lbs = num(p.weight)
  const isDef = !/^\d+$/.test(playerId)
  const team = sleeperTeam(p.team ?? (isDef ? playerId : undefined))
  return {
    playerId,
    name: isDef ? (team?.displayName ?? playerId) : p.full_name || [p.first_name, p.last_name].filter(Boolean).join(' ') || playerId,
    firstName: p.first_name ?? undefined,
    lastName: p.last_name ?? undefined,
    position: p.position ?? (isDef ? 'DEF' : undefined),
    team: toEspnAbbr(p.team ?? (isDef ? playerId : undefined)),
    number: typeof p.number === 'number' ? p.number : undefined,
    age: typeof p.age === 'number' ? p.age : undefined,
    heightCm: inches > 0 ? Math.round(inches * 2.54) : undefined,
    weightKg: lbs > 0 ? Math.round(lbs * 0.4536) : undefined,
    heightImperial: inches > 0 ? `${Math.floor(inches / 12)}' ${inches % 12}"` : undefined,
    weightLbs: lbs > 0 ? lbs : undefined,
    college: p.college ?? undefined,
    yearsExp: typeof p.years_exp === 'number' ? p.years_exp : undefined,
    birthDate: p.birth_date ?? undefined,
    status: p.status ?? undefined,
    injuryStatus: p.injury_status ?? undefined,
    injuryBodyPart: p.injury_body_part ?? undefined,
    injuryNotes: p.injury_notes ?? undefined,
    practice: p.practice_participation ?? undefined,
    depthChartPosition: p.depth_chart_position ?? undefined,
    depthChartOrder: typeof p.depth_chart_order === 'number' ? p.depth_chart_order : undefined,
    espnId: p.espn_id ? String(p.espn_id) : undefined,
  }
}

export interface FantasyGameLogWeek {
  week: number
  date?: string
  team?: string
  opponent?: string
  pts: Record<ScoringFormat, number>
  stats: Record<string, number>
}

export interface FantasyGameLog {
  season: number
  weeks: FantasyGameLogWeek[]
  totals: { gp: number; pts: Record<ScoringFormat, number>; posRank: Partial<Record<ScoringFormat, number>>; stats: Record<string, number> }
}

const GAMELOG_KEYS = Array.from(new Set(Object.values(FANTASY_STAT_KEYS).flat()))

export async function fetchFantasyGameLog(
  playerId: string,
  season: number,
  seasonType = 'regular',
  signal?: AbortSignal,
): Promise<FantasyGameLog> {
  const base = `${ROOT}/stats/nfl/player/${encodeURIComponent(playerId)}?season_type=${seasonType}&season=${season}`
  const [weekly, total] = await Promise.all([
    getJson<Raw>(`${base}&grouping=week`, {}, signal),
    getJson<Raw>(base, null, signal),
  ])
  const pick = (s: Raw) => {
    const out: Record<string, number> = {}
    for (const k of GAMELOG_KEYS) if (s?.[k] !== undefined && s?.[k] !== null) out[k] = num(s[k])
    return out
  }
  const weeks: FantasyGameLogWeek[] = []
  for (const [weekKey, row] of Object.entries<Raw>(weekly && typeof weekly === 'object' ? weekly : {})) {
    if (!row?.stats) continue
    const s = row.stats
    // Nur Wochen mit Einsatz: `gms_active` allein heißt "im Kader, aber nicht gespielt"
    if (!num(s.gp) && (s.pts_ppr === undefined || s.pts_ppr === null)) continue
    weeks.push({
      week: Number(weekKey),
      date: row.date ?? undefined,
      team: toEspnAbbr(row.team),
      opponent: toEspnAbbr(row.opponent),
      pts: { ppr: num(s.pts_ppr), half_ppr: num(s.pts_half_ppr), std: num(s.pts_std) },
      stats: pick(s),
    })
  }
  weeks.sort((a, b) => a.week - b.week)
  const ts = total?.stats ?? {}
  const sum = (f: ScoringFormat) => weeks.reduce((acc, w) => acc + w.pts[f], 0)
  return {
    season,
    weeks,
    totals: {
      gp: num(ts.gp) || weeks.length,
      pts: {
        ppr: ts.pts_ppr !== undefined ? num(ts.pts_ppr) : sum('ppr'),
        half_ppr: ts.pts_half_ppr !== undefined ? num(ts.pts_half_ppr) : sum('half_ppr'),
        std: ts.pts_std !== undefined ? num(ts.pts_std) : sum('std'),
      },
      posRank: {
        ppr: rank(ts.pos_rank_ppr),
        half_ppr: rank(ts.pos_rank_half_ppr),
        std: rank(ts.pos_rank_std),
      },
      stats: pick(ts),
    },
  }
}

/* ------------------------------------------------------------------ */
/* Trends (Waiver-Adds/Drops)                                           */
/* ------------------------------------------------------------------ */

export interface TrendingEntry {
  playerId: string
  count: number
}

export async function fetchTrending(type: 'add' | 'drop', limit = 10, signal?: AbortSignal): Promise<TrendingEntry[]> {
  const raw = await getJson<Raw>(`${ROOT}/v1/players/nfl/trending/${type}?lookback_hours=24&limit=${limit}`, [], signal)
  return (Array.isArray(raw) ? raw : [])
    .filter((r) => r?.player_id)
    .map((r) => ({ playerId: String(r.player_id), count: num(r.count) }))
}

/* ------------------------------------------------------------------ */
/* Namensabgleich ESPN ↔ Sleeper                                        */
/* ------------------------------------------------------------------ */

/**
 * Normalisiert einen Spielernamen für den Abgleich zwischen ESPN und Sleeper:
 * Akzente, Satzzeichen und Namenszusätze (Jr., Sr., II–V) fallen weg.
 * (Gleiches Vorgehen wie in ff-gameday: 455 von 457 Spielern über den Namen verknüpft.)
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.'’,-]/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function findFantasyMatch(rows: FantasyPlayerRow[], name: string, teamAbbr?: string): FantasyPlayerRow | undefined {
  const target = normalizeName(name)
  const candidates = rows.filter((r) => normalizeName(r.name) === target)
  if (candidates.length <= 1) return candidates[0]
  return candidates.find((r) => r.team === teamAbbr) ?? candidates[0]
}
