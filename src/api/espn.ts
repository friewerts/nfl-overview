/**
 * Schlanker Client für die öffentliche (inoffizielle) ESPN-API.
 *
 * Wichtig: Es werden ausschließlich "simple requests" (GET ohne eigene Header)
 * gesendet. ESPN beantwortet CORS-Preflights (OPTIONS) mit 403 – ein einziger
 * eigener Header würde also jeden Request im Browser scheitern lassen.
 */

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'
const SITE_V2 = 'https://site.api.espn.com/apis/v2/sports/football/nfl'
const WEB_V3 = 'https://site.web.api.espn.com/apis/site/v3/sports/football/nfl'
const COMMON_V3 = 'https://site.web.api.espn.com/apis/common/v3/sports/football/nfl'

export class ApiError extends Error {
  readonly status: number
  readonly url: string

  constructor(status: number, url: string) {
    super(`ESPN-API antwortete mit HTTP ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.url = url
  }
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new ApiError(res.status, url)
  return (await res.json()) as T
}

function withParams(base: string, params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const qs = search.toString()
  return qs ? `${base}?${qs}` : base
}

export interface WeekParams {
  season?: number
  seasonType?: number
  week?: number
}

export const endpoints = {
  scoreboard: ({ season, seasonType, week }: WeekParams = {}) =>
    withParams(`${SITE}/scoreboard`, { dates: season, seasontype: seasonType, week }),

  standings: (season?: number) =>
    withParams(`${SITE_V2}/standings`, { level: 3, season, seasontype: 2 }),

  summary: (eventId: string) => withParams(`${SITE}/summary`, { event: eventId }),

  teamSchedule: (teamId: string, season?: number, seasonType?: number) =>
    withParams(`${SITE}/teams/${teamId}/schedule`, { season, seasontype: seasonType }),

  teamRoster: (teamId: string) => `${SITE}/teams/${teamId}/roster`,

  leaders: (seasonType = 2, season?: number) =>
    withParams(`${WEB_V3}/leaders`, { season, seasontype: seasonType, limit: 10 }),

  teamStats: (seasonType = 2, season?: number) =>
    withParams(`${COMMON_V3}/statistics/byteam`, {
      region: 'us',
      lang: 'en',
      contentorigin: 'espn',
      limit: 32,
      season,
      seasontype: seasonType,
    }),

  news: (teamId?: string, limit = 30) => withParams(`${SITE}/news`, { team: teamId, limit }),
}

/**
 * Liefert eine verkleinerte Version eines ESPN-Bildes über den ESPN-"combiner"
 * (spart z. B. bei Logos ~90 % Datenvolumen). Fremde URLs bleiben unverändert.
 */
export function espnImage(url: string | undefined, width: number, height = width): string | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url)
    if (parsed.hostname !== 'a.espncdn.com' || parsed.pathname.startsWith('/combiner')) return url
    return `https://a.espncdn.com/combiner/i?img=${parsed.pathname}&w=${width}&h=${height}&scale=crop&cquality=80`
  } catch {
    return url
  }
}
