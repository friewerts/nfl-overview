/**
 * TanStack-Query-Hooks für alle Datenquellen. Jede queryFn normalisiert die
 * Rohdaten sofort – im (persistierten) Cache landen nur die schlanken App-Modelle.
 */
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { endpoints, getJson, type WeekParams } from './espn'
import {
  normalizeLeaders,
  normalizeNews,
  normalizeRoster,
  normalizeSchedule,
  normalizeScoreboard,
  normalizeStandings,
  normalizeSummary,
  normalizeTeamStats,
} from './normalize'
import { fetchAdvancedStats, fetchGameAdvancedStats, fetchGamePlayerStats } from './nflverse'
import { fetchPlayerGameLog, fetchPlayerProfile } from './player'
import {
  fetchFantasyGameLog,
  fetchFantasySeason,
  fetchFantasyWeek,
  fetchSleeperPlayer,
  fetchSleeperState,
  fetchTrending,
  type FantasyPosition,
} from './sleeper'
import type { Game, GameSummary, Scoreboard } from './types'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

/** Polling-Takt abhängig davon, ob gerade gespielt wird. */
export function liveInterval(games: Pick<Game, 'state' | 'date'>[], now = Date.now()): number {
  if (games.some((g) => g.state === 'in')) return 15 * SECOND
  const kickoffSoon = games.some((g) => {
    if (g.state !== 'pre') return false
    const delta = new Date(g.date).getTime() - now
    // Anstoß in den nächsten 20 Minuten oder überfällig (Spiel noch nicht als live gemeldet)
    return delta < 20 * MINUTE && delta > -4 * HOUR
  })
  return kickoffSoon ? 30 * SECOND : 5 * MINUTE
}

export function useScoreboard(params: WeekParams) {
  return useQuery({
    queryKey: ['scoreboard', params.season ?? null, params.seasonType ?? null, params.week ?? null],
    queryFn: async ({ signal }) => normalizeScoreboard(await getJson(endpoints.scoreboard(params), signal)),
    staleTime: 10 * SECOND,
    refetchInterval: (query) => (query.state.data ? liveInterval((query.state.data as Scoreboard).games) : false),
    placeholderData: keepPreviousData,
  })
}

export function useStandings(season?: number) {
  return useQuery({
    queryKey: ['standings', season ?? null],
    queryFn: async ({ signal }) => normalizeStandings(await getJson(endpoints.standings(season), signal)),
    staleTime: 5 * MINUTE,
  })
}

export function useGameSummary(eventId: string) {
  return useQuery({
    queryKey: ['summary', eventId],
    queryFn: async ({ signal }) => normalizeSummary(await getJson(endpoints.summary(eventId), signal)),
    staleTime: 10 * SECOND,
    refetchInterval: (query) => {
      const data = query.state.data as GameSummary | undefined
      if (!data || data.game.state === 'post') return false
      return liveInterval([data.game])
    },
    enabled: Boolean(eventId),
  })
}

export function useTeamSchedule(teamId: string | undefined, season?: number, seasonType?: number) {
  return useQuery({
    queryKey: ['schedule', teamId, season ?? null, seasonType ?? null],
    queryFn: async ({ signal }) =>
      normalizeSchedule(await getJson(endpoints.teamSchedule(teamId!, season, seasonType), signal), teamId!),
    staleTime: 5 * MINUTE,
    enabled: Boolean(teamId),
  })
}

export function useTeamRoster(teamId: string | undefined) {
  return useQuery({
    queryKey: ['roster', teamId],
    queryFn: async ({ signal }) => normalizeRoster(await getJson(endpoints.teamRoster(teamId!), signal), teamId!),
    staleTime: 6 * HOUR,
    enabled: Boolean(teamId),
  })
}

export function useLeaders(seasonType = 2) {
  return useQuery({
    queryKey: ['leaders', seasonType],
    queryFn: async ({ signal }) => normalizeLeaders(await getJson(endpoints.leaders(seasonType), signal)),
    staleTime: 30 * MINUTE,
  })
}

export function useTeamStats(seasonType = 2) {
  return useQuery({
    queryKey: ['teamStats', seasonType],
    queryFn: async ({ signal }) => normalizeTeamStats(await getJson(endpoints.teamStats(seasonType), signal)),
    staleTime: 30 * MINUTE,
  })
}

/** EPA, Success Rate & Co. – vorberechnet aus nflverse-Daten, ändert sich höchstens täglich */
export function useAdvancedStats() {
  return useQuery({
    queryKey: ['advancedStats'],
    queryFn: ({ signal }) => fetchAdvancedStats(signal),
    staleTime: 30 * MINUTE,
  })
}

/** Advanced Stats pro Spiel – ebenso vorberechnet, für die Spielseite */
export function useGameAdvancedStats(enabled = true) {
  return useQuery({
    queryKey: ['gameAdvancedStats'],
    queryFn: ({ signal }) => fetchGameAdvancedStats(signal),
    staleTime: 30 * MINUTE,
    enabled,
  })
}

/** Spielerwerte eines Spiels (eine kleine Datei pro Spiel) – nur mit Saison und Spielschlüssel */
export function useGamePlayerStats(season: number | undefined, key: string | undefined) {
  return useQuery({
    queryKey: ['gamePlayerStats', season, key],
    queryFn: ({ signal }) => fetchGamePlayerStats(season!, key!, signal),
    staleTime: 30 * MINUTE,
    enabled: season !== undefined && key !== undefined,
  })
}

export function useNews(teamId?: string, limit = 30) {
  return useQuery({
    queryKey: ['news', teamId ?? null, limit],
    queryFn: async ({ signal }) => normalizeNews(await getJson(endpoints.news(teamId, limit), signal)),
    staleTime: 10 * MINUTE,
  })
}

export function usePlayerProfile(id: string | undefined) {
  return useQuery({
    queryKey: ['player', id],
    queryFn: ({ signal }) => fetchPlayerProfile(id!, signal),
    staleTime: HOUR,
    enabled: Boolean(id),
  })
}

export function usePlayerGameLog(id: string | undefined) {
  return useQuery({
    queryKey: ['playerGameLog', id],
    queryFn: ({ signal }) => fetchPlayerGameLog(id!, signal),
    staleTime: 30 * MINUTE,
    enabled: Boolean(id),
  })
}

/* ------------------------------------------------------------------ */
/* Sleeper                                                              */
/* ------------------------------------------------------------------ */

export function useSleeperState() {
  return useQuery({
    queryKey: ['sleeper', 'state'],
    queryFn: ({ signal }) => fetchSleeperState(signal),
    staleTime: 30 * MINUTE,
  })
}

export function useFantasySeason(season: number | undefined, position: FantasyPosition | undefined) {
  return useQuery({
    queryKey: ['sleeper', 'season', season, position],
    queryFn: ({ signal }) => fetchFantasySeason(season!, position!, 'regular', signal),
    staleTime: 15 * MINUTE,
    enabled: Boolean(season && position),
  })
}

export function useFantasyWeek(
  season: number | undefined,
  week: number | undefined,
  positions: FantasyPosition[],
  options: { live?: boolean; enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ['sleeper', 'week', season, week, positions.join(',')],
    queryFn: ({ signal }) => fetchFantasyWeek(season!, week!, positions, 'regular', signal),
    staleTime: options.live ? 30 * SECOND : 5 * MINUTE,
    refetchInterval: options.live ? MINUTE : false,
    enabled: Boolean(season && week && positions.length) && options.enabled !== false,
  })
}

export function useSleeperPlayer(playerId: string | undefined) {
  return useQuery({
    queryKey: ['sleeper', 'player', playerId],
    queryFn: ({ signal }) => fetchSleeperPlayer(playerId!, signal),
    staleTime: 12 * HOUR,
    enabled: Boolean(playerId),
  })
}

export function useSleeperPlayers(playerIds: string[]) {
  return useQueries({
    queries: playerIds.map((id) => ({
      queryKey: ['sleeper', 'player', id],
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchSleeperPlayer(id, signal),
      staleTime: 12 * HOUR,
    })),
  })
}

export function useFantasyGameLog(playerId: string | undefined, season: number | undefined) {
  return useQuery({
    queryKey: ['sleeper', 'gamelog', playerId, season],
    queryFn: ({ signal }) => fetchFantasyGameLog(playerId!, season!, 'regular', signal),
    staleTime: 15 * MINUTE,
    enabled: Boolean(playerId && season),
  })
}

export function useTrending(type: 'add' | 'drop', limit = 10) {
  return useQuery({
    queryKey: ['sleeper', 'trending', type, limit],
    queryFn: ({ signal }) => fetchTrending(type, limit, signal),
    staleTime: 30 * MINUTE,
  })
}
