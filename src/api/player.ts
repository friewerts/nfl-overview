/**
 * ESPN-Spielerprofil (Athlete) und Gamelog.
 */
import { getJson } from './espn'
import { teamInfo, toNumber } from './normalize'
import type { TeamInfo } from './types'

/* eslint-disable @typescript-eslint/no-explicit-any -- Rohdaten der ESPN-API sind untypisiert */
type Raw = any

const COMMON_V3 = 'https://site.web.api.espn.com/apis/common/v3/sports/football/nfl'

export interface PlayerProfile {
  id: string
  name: string
  jersey?: string
  position?: string
  positionName?: string
  team?: TeamInfo
  headshot?: string
  age?: number
  height?: string
  weight?: string
  birthDate?: string
  birthPlace?: string
  experience?: string
  draft?: string
  college?: string
  status?: string
  injury?: string
  summaryTitle?: string
  summary: { label: string; value: string; rank?: string }[]
}

export interface GameLogRow {
  eventId: string
  week?: number
  date: string
  atVs: string
  opponent?: TeamInfo
  result?: string
  score?: string
  stats: string[]
}

export interface GameLogSeason {
  label: string
  rows: GameLogRow[]
  totals?: string[]
}

export interface GameLog {
  groups: { name: string; label: string; columns: string[] }[]
  seasons: GameLogSeason[]
}

function s(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : typeof value === 'number' ? String(value) : undefined
}

export function normalizeAthlete(raw: Raw): PlayerProfile {
  const a = raw?.athlete ?? {}
  const injury = Array.isArray(a.injuries) ? a.injuries[0] : undefined
  return {
    id: s(a.id) ?? '',
    name: s(a.displayName) ?? s(a.fullName) ?? '',
    jersey: s(a.jersey),
    position: s(a.position?.abbreviation),
    positionName: s(a.position?.displayName),
    team: a.team ? teamInfo(a.team) : undefined,
    headshot: s(a.headshot?.href),
    age: typeof a.age === 'number' ? a.age : undefined,
    height: s(a.displayHeight),
    weight: s(a.displayWeight),
    birthDate: s(a.displayDOB),
    birthPlace: s(a.displayBirthPlace),
    experience: s(a.displayExperience),
    draft: s(a.displayDraft),
    college: s(a.college?.name),
    status: s(a.status?.name),
    injury: s(injury?.status) ?? s(injury?.type?.description),
    summaryTitle: s(a.statsSummary?.displayName),
    summary: (Array.isArray(a.statsSummary?.statistics) ? a.statsSummary.statistics : []).map((st: Raw) => ({
      label: s(st?.shortDisplayName) ?? s(st?.displayName) ?? '',
      value: s(st?.displayValue) ?? '–',
      rank: s(st?.rankDisplayValue),
    })),
  }
}

const GROUP_LABELS: Record<string, string> = {
  passing: 'Passing',
  rushing: 'Rushing',
  receiving: 'Receiving',
  fumbles: 'Fumbles',
  defensive: 'Defense',
  defensiveInterceptions: 'Interceptions',
  kicking: 'Kicking',
  punting: 'Punting',
  returning: 'Returns',
  scoring: 'Scoring',
}

export function normalizeGameLog(raw: Raw): GameLog {
  const labels: string[] = Array.isArray(raw?.labels) ? raw.labels.map(String) : []
  const groups: GameLog['groups'] = []
  let offset = 0
  for (const cat of Array.isArray(raw?.categories) ? raw.categories : []) {
    const count = toNumber(cat?.count)
    groups.push({
      name: s(cat?.name) ?? '',
      label: GROUP_LABELS[cat?.name] ?? s(cat?.displayName) ?? '',
      columns: labels.slice(offset, offset + count),
    })
    offset += count
  }
  if (groups.length === 0 && labels.length) groups.push({ name: 'stats', label: 'Statistiken', columns: labels })

  const events: Record<string, Raw> = raw?.events && typeof raw.events === 'object' ? raw.events : {}
  const seasons: GameLogSeason[] = (Array.isArray(raw?.seasonTypes) ? raw.seasonTypes : []).map((st: Raw) => {
    const rows: GameLogRow[] = []
    for (const cat of Array.isArray(st?.categories) ? st.categories : []) {
      for (const ev of Array.isArray(cat?.events) ? cat.events : []) {
        const meta = events[ev?.eventId] ?? {}
        rows.push({
          eventId: s(ev?.eventId) ?? '',
          week: typeof meta.week === 'number' ? meta.week : undefined,
          date: s(meta.gameDate) ?? '',
          atVs: s(meta.atVs) ?? '',
          opponent: meta.opponent ? teamInfo(meta.opponent) : undefined,
          result: s(meta.gameResult),
          score: s(meta.score),
          stats: Array.isArray(ev?.stats) ? ev.stats.map(String) : [],
        })
      }
    }
    rows.sort((a, b) => a.date.localeCompare(b.date))
    const totals = Array.isArray(st?.summary?.stats) ? st.summary.stats.find((t: Raw) => t?.type === 'total') ?? st.summary.stats[0] : undefined
    return {
      label: (s(st?.displayName) ?? '').replace(/^\d{4}\s+/, '').replace('Regular Season', 'Regular Season').replace('Postseason', 'Playoffs'),
      rows,
      totals: Array.isArray(totals?.stats) ? totals.stats.map(String) : undefined,
    }
  })

  return { groups, seasons: seasons.filter((x) => x.rows.length > 0) }
}

export async function fetchPlayerProfile(id: string, signal?: AbortSignal): Promise<PlayerProfile> {
  return normalizeAthlete(await getJson(`${COMMON_V3}/athletes/${encodeURIComponent(id)}`, signal))
}

export async function fetchPlayerGameLog(id: string, signal?: AbortSignal): Promise<GameLog> {
  return normalizeGameLog(await getJson(`${COMMON_V3}/athletes/${encodeURIComponent(id)}/gamelog`, signal))
}
