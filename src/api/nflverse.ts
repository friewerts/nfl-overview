/**
 * Advanced Stats (EPA, Success Rate & Co.) aus den Play-by-Play-Daten von nflverse.
 *
 * Der Browser rechnet hier nichts: Die Kennzahlen entstehen im Deploy-Workflow
 * (scripts/update-advanced-stats.mjs, in der Saison täglich) und liegen als
 * statische Datei auf der eigenen Domain. Die nflverse-Downloads selbst haben keine
 * CORS-Header und wären mit bis zu 20 MB pro Saison auch zu groß.
 */
import { teamById } from '../lib/teams'
import type { AdvancedSeasonStats, AdvancedSideStats, AdvancedStats } from './types'

export const ADVANCED_STATS_URL = `${import.meta.env.BASE_URL}data/advanced-stats.json`

/** Version des Formats, das scripts/update-advanced-stats.mjs schreibt */
const FORMAT_VERSION = 1

export class AdvancedStatsError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'AdvancedStatsError'
    this.status = status
  }
}

export async function fetchAdvancedStats(signal?: AbortSignal): Promise<AdvancedStats> {
  const res = await fetch(ADVANCED_STATS_URL, { signal })
  if (!res.ok) throw new AdvancedStatsError(res.status, `Advanced Stats sind gerade nicht verfügbar (HTTP ${res.status})`)
  // Ohne die Datei antwortet der Dev-Server mit der index.html (SPA-Fallback) – wie ein 404 behandeln
  if (!res.headers.get('content-type')?.includes('json')) {
    throw new AdvancedStatsError(404, 'Advanced Stats sind gerade nicht verfügbar')
  }
  return normalizeAdvancedStats(await res.json())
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
