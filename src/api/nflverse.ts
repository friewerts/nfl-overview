/**
 * Advanced Stats (EPA, Success Rate & Co.) aus den Play-by-Play-Daten von nflverse.
 *
 * Der Browser rechnet hier nichts: Die Kennzahlen entstehen im Deploy-Workflow
 * (scripts/update-advanced-stats.mjs, in der Saison täglich) und liegen als
 * statische Datei auf der eigenen Domain. Die nflverse-Downloads selbst haben keine
 * CORS-Header und wären mit bis zu 20 MB pro Saison auch zu groß.
 */
import { teamById } from '../lib/teams'
import type {
  AdvancedGameStats,
  AdvancedSeasonStats,
  AdvancedSideStats,
  AdvancedStats,
  GameAdvancedStats,
  GameAdvancedTeam,
  GamePlayerBase,
  GamePlayerStats,
  GamePlayerTeam,
} from './types'

export const ADVANCED_STATS_URL = `${import.meta.env.BASE_URL}data/advanced-stats.json`
export const GAME_STATS_URL = `${import.meta.env.BASE_URL}data/game-stats.json`

/** Spielerwerte: eine Datei pro Spiel, Schlüssel wie in game-stats.json */
export function gamePlayersUrl(season: number, key: string): string {
  return `${import.meta.env.BASE_URL}data/games/${season}/${key}.json`
}

/** Versionen der Formate, die scripts/update-advanced-stats.mjs schreibt */
const FORMAT_VERSION = 1
const GAME_FORMAT_VERSION = 1
const PLAYER_FORMAT_VERSION = 1

export class AdvancedStatsError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'AdvancedStatsError'
    this.status = status
  }
}

async function getStatsFile(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new AdvancedStatsError(res.status, `Advanced Stats sind gerade nicht verfügbar (HTTP ${res.status})`)
  // Ohne die Datei antwortet der Dev-Server mit der index.html (SPA-Fallback) – wie ein 404 behandeln
  if (!res.headers.get('content-type')?.includes('json')) {
    throw new AdvancedStatsError(404, 'Advanced Stats sind gerade nicht verfügbar')
  }
  return res.json()
}

export async function fetchAdvancedStats(signal?: AbortSignal): Promise<AdvancedStats> {
  return normalizeAdvancedStats(await getStatsFile(ADVANCED_STATS_URL, signal))
}

export async function fetchGameAdvancedStats(signal?: AbortSignal): Promise<AdvancedGameStats> {
  return normalizeGameAdvancedStats(await getStatsFile(GAME_STATS_URL, signal))
}

export async function fetchGamePlayerStats(season: number, key: string, signal?: AbortSignal): Promise<GamePlayerStats> {
  return normalizeGamePlayerStats(await getStatsFile(gamePlayersUrl(season, key), signal))
}

/* eslint-disable @typescript-eslint/no-explicit-any -- Rohdaten aus JSON sind untypisiert */
type Raw = any

function value(raw: unknown): number | undefined {
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined
}

function count(raw: unknown): number {
  return value(raw) ?? 0
}

function normalizeSide(raw: Raw): AdvancedSideStats {
  return {
    plays: count(raw?.plays),
    epa: value(raw?.epa),
    sr: value(raw?.sr),
    dropbacks: count(raw?.dropbacks),
    passEpa: value(raw?.passEpa),
    passSr: value(raw?.passSr),
    rushes: count(raw?.rushes),
    rushEpa: value(raw?.rushEpa),
    rushSr: value(raw?.rushSr),
    explosive: value(raw?.explosive),
    cpoe: value(raw?.cpoe),
    rzDrives: count(raw?.rzDrives),
    rzTd: value(raw?.rzTd),
    sackRate: value(raw?.sackRate),
    proe: value(raw?.proe),
    pressureRate: value(raw?.pressureRate),
    sacksPerPressure: value(raw?.sacksPerPressure),
    timeToThrow: value(raw?.timeToThrow),
    charted: value(raw?.charted),
    paRate: value(raw?.paRate),
    paEpa: value(raw?.paEpa),
    noPaEpa: value(raw?.noPaEpa),
    motionRate: value(raw?.motionRate),
    underCenterRate: value(raw?.underCenterRate),
    noHuddleRate: value(raw?.noHuddleRate),
    screenRate: value(raw?.screenRate),
    rpoRate: value(raw?.rpoRate),
    blitzRate: value(raw?.blitzRate),
    blitzEpa: value(raw?.blitzEpa),
    noBlitzEpa: value(raw?.noBlitzEpa),
    avgRushers: value(raw?.avgRushers),
    boxRate: value(raw?.boxRate),
  }
}

export function normalizeAdvancedStats(raw: Raw): AdvancedStats {
  if (raw?.version !== FORMAT_VERSION) {
    throw new AdvancedStatsError(422, `Unbekanntes Format der Advanced Stats (Version ${String(raw?.version)})`)
  }
  const seasonTypes: AdvancedSeasonStats[] = Object.entries((raw.seasonTypes ?? {}) as Record<string, Raw>)
    .map(([key, entry]) => ({
      seasonType: Number(key),
      throughWeek: count(entry?.throughWeek),
      games: count(entry?.games),
      ftnGames: value(entry?.ftnGames),
      pressureGames: value(entry?.pressureGames),
      teams: Object.entries((entry?.teams ?? {}) as Record<string, Raw>)
        .filter(([id]) => teamById(id))
        .map(([id, team]) => ({
          teamId: id,
          games: count(team?.games),
          off: normalizeSide(team?.off),
          def: normalizeSide(team?.def),
        })),
    }))
    .filter((s) => (s.seasonType === 2 || s.seasonType === 3) && s.teams.length > 0)

  return {
    season: count(raw.season),
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : undefined,
    sourceUpdatedAt: typeof raw.sourceUpdatedAt === 'string' ? raw.sourceUpdatedAt : undefined,
    ftnUpdatedAt: typeof raw.ftn?.updatedAt === 'string' ? raw.ftn.updatedAt : undefined,
    seasonTypes,
  }
}

function normalizeGameTeam(raw: Raw): GameAdvancedTeam | undefined {
  const teamId = typeof raw?.team === 'string' ? raw.team : undefined
  if (!teamId || !teamById(teamId)) return undefined
  return { teamId, off: normalizeSide(raw?.off), def: { blitzRate: value(raw?.def?.blitzRate) } }
}

export function normalizeGameAdvancedStats(raw: Raw): AdvancedGameStats {
  if (raw?.version !== GAME_FORMAT_VERSION) {
    throw new AdvancedStatsError(422, `Unbekanntes Format der Werte pro Spiel (Version ${String(raw?.version)})`)
  }
  const games: Record<string, GameAdvancedStats> = {}
  for (const [key, entry] of Object.entries((raw.games ?? {}) as Record<string, Raw>)) {
    const away = normalizeGameTeam(entry?.away)
    const home = normalizeGameTeam(entry?.home)
    if (!away || !home || typeof entry?.id !== 'string') continue
    games[key] = { id: entry.id, away, home }
  }
  return {
    season: count(raw.season),
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : undefined,
    sourceUpdatedAt: typeof raw.sourceUpdatedAt === 'string' ? raw.sourceUpdatedAt : undefined,
    games,
  }
}

function playerBase(raw: Raw): GamePlayerBase | undefined {
  if (typeof raw?.name !== 'string' || !raw.name) return undefined
  return { id: typeof raw.id === 'string' && raw.id ? raw.id : undefined, name: raw.name }
}

/** Zeilen einer Spielertabelle – Einträge ohne Namen fallen weg */
function playerRows<T>(raw: Raw, map: (row: Raw, base: GamePlayerBase) => T): T[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((row) => {
    const base = playerBase(row)
    return base ? [map(row, base)] : []
  })
}

function normalizeGamePlayerTeam(raw: Raw): GamePlayerTeam | undefined {
  const teamId = typeof raw?.team === 'string' ? raw.team : undefined
  if (!teamId || !teamById(teamId)) return undefined
  return {
    teamId,
    passing: playerRows(raw.passing, (r, base) => ({
      ...base,
      dropbacks: count(r.dropbacks),
      epa: value(r.epa),
      epaTotal: value(r.epaTotal),
      sr: value(r.sr),
      cpoe: value(r.cpoe),
      pressureRate: value(r.pressureRate),
      timeToThrow: value(r.timeToThrow),
    })),
    rushing: playerRows(raw.rushing, (r, base) => ({
      ...base,
      rushes: count(r.rushes),
      epa: value(r.epa),
      epaTotal: value(r.epaTotal),
      sr: value(r.sr),
      long: count(r.long),
    })),
    receiving: playerRows(raw.receiving, (r, base) => ({
      ...base,
      targets: count(r.targets),
      share: value(r.share),
      adot: value(r.adot),
      yac: count(r.yac),
      epa: value(r.epa),
      epaTotal: value(r.epaTotal),
      sr: value(r.sr),
    })),
    passRush: playerRows(raw.passRush, (r, base) => ({
      ...base,
      pressures: count(r.pressures),
      sacks: count(r.sacks),
      hurries: count(r.hurries),
      hits: count(r.hits),
    })),
  }
}

export function normalizeGamePlayerStats(raw: Raw): GamePlayerStats {
  if (raw?.version !== PLAYER_FORMAT_VERSION) {
    throw new AdvancedStatsError(422, `Unbekanntes Format der Spielerwerte (Version ${String(raw?.version)})`)
  }
  const away = normalizeGamePlayerTeam(raw.away)
  const home = normalizeGamePlayerTeam(raw.home)
  if (!away || !home || typeof raw.id !== 'string') throw new AdvancedStatsError(422, 'Spielerwerte unvollständig')
  return { season: count(raw.season), id: raw.id, away, home }
}
