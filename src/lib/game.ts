import type { Game } from '../api/types'
import { formatShortDay, formatTime } from './format'

export function periodLabel(period: number): string {
  if (period <= 0) return ''
  if (period <= 4) return `Q${period}`
  return period === 5 ? 'OT' : `${period - 4}OT`
}

export interface StatusLabel {
  primary: string
  secondary?: string
  live: boolean
  final: boolean
}

/** Deutsche Statusanzeige für ein Spiel (Anstoß, Viertel + Uhr, Halbzeit, Final …) */
export function gameStatusLabel(game: Pick<Game, 'status' | 'state' | 'date' | 'timeValid'>): StatusLabel {
  const { status, state } = game
  switch (status.name) {
    case 'STATUS_POSTPONED':
      return { primary: 'Verschoben', live: false, final: false }
    case 'STATUS_CANCELED':
      return { primary: 'Abgesagt', live: false, final: false }
    case 'STATUS_DELAYED':
    case 'STATUS_RAIN_DELAY':
    case 'STATUS_SUSPENDED':
      return { primary: 'Unterbrochen', live: state === 'in', final: false }
  }
  if (state === 'pre') {
    return {
      primary: game.timeValid ? formatTime(game.date) : 'TBD',
      secondary: formatShortDay(game.date),
      live: false,
      final: false,
    }
  }
  if (state === 'in') {
    if (status.name === 'STATUS_HALFTIME') return { primary: 'Halbzeit', live: true, final: false }
    if (status.name === 'STATUS_END_PERIOD') {
      return { primary: `Ende ${periodLabel(status.period)}`, live: true, final: false }
    }
    const clock = status.clock && status.clock !== '0:00' ? ` · ${status.clock}` : ''
    return { primary: `${periodLabel(status.period)}${clock}`, live: true, final: false }
  }
  const overtime = status.period > 4 || /\bOT\b/i.test(status.detail)
  return { primary: overtime ? 'Final · OT' : 'Final', live: false, final: true }
}

/** Gruppiert Spiele nach lokalem Kalendertag */
export function groupByDay<T extends { date: string }>(items: T[], keyFn: (date: string) => string): { key: string; date: string; items: T[] }[] {
  const groups = new Map<string, { key: string; date: string; items: T[] }>()
  for (const item of items) {
    const key = keyFn(item.date)
    const group = groups.get(key)
    if (group) group.items.push(item)
    else groups.set(key, { key, date: item.date, items: [item] })
  }
  return [...groups.values()]
}

export function isFavoriteGame(game: Game, favoriteTeamId: string | null): boolean {
  return Boolean(favoriteTeamId && (game.home.team.id === favoriteTeamId || game.away.team.id === favoriteTeamId))
}

/**
 * Ballposition aus `possessionText` ("KC 35") – bewusst nicht aus `yardLine`, dessen
 * Zählrichtung ESPN nicht garantiert (siehe ff-gameday/CLAUDE.md).
 * Rückgabe: Yards von der Endzone des Gastteams (links) aus, 0–100.
 */
export function ballPosition(game: Game): number | undefined {
  const text = game.situation?.possessionText
  if (!text) return undefined
  const match = /^([A-Z]{2,3})\s+(\d{1,2})$/.exec(text.trim())
  if (!match) {
    const mid = /(\d{1,2})$/.exec(text.trim())
    return mid && Number(mid[1]) === 50 ? 50 : undefined
  }
  const [, abbr, yard] = match
  const yards = Number(yard)
  if (abbr === game.away.team.abbr) return yards
  if (abbr === game.home.team.abbr) return 100 - yards
  return undefined
}
