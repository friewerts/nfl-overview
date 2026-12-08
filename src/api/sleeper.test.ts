import { afterEach, describe, expect, it, vi } from 'vitest'
import season from './__fixtures__/sleeper-season.json'
import gamelog from './__fixtures__/sleeper-gamelog.json'
import playerSeason from './__fixtures__/sleeper-player-season.json'
import player from './__fixtures__/sleeper-player.json'
import state from './__fixtures__/sleeper-state.json'
import {
  fetchFantasyGameLog,
  fetchSleeperPlayer,
  fetchSleeperState,
  findFantasyMatch,
  normalizeFantasyRows,
  normalizeName,
  sleeperHeadshot,
  toEspnAbbr,
  toSleeperAbbr,
} from './sleeper'

function mockFetch(routes: Record<string, unknown>) {
  const fn = vi.fn(async (url: string) => {
    const key = Object.keys(routes).find((k) => url.includes(k))
    if (!key) return new Response('not found', { status: 404 })
    return new Response(JSON.stringify(routes[key]), { status: 200, headers: { 'content-type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('Team-Codes', () => {
  it('übersetzt WAS ↔ WSH, alles andere bleibt gleich', () => {
    expect(toEspnAbbr('WAS')).toBe('WSH')
    expect(toEspnAbbr('kc')).toBe('KC')
    expect(toSleeperAbbr('WSH')).toBe('WAS')
    expect(toSleeperAbbr('LAR')).toBe('LAR')
  })
})

describe('normalizeFantasyRows', () => {
  it('liest Punkte, Ränge und die positionsrelevanten Stats', () => {
    const rows = normalizeFantasyRows(season.qb, 'QB')
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({ name: 'Joe Burrow', team: 'CIN', position: 'QB', gp: 12 })
    expect(rows[0]!.pts.ppr).toBeCloseTo(288.58)
    expect(rows[0]!.posRank.ppr).toBe(1)
    expect(rows[0]!.stats.pass_yd).toBeGreaterThan(0)
    // Nur die für QBs gespeicherten Schlüssel
    expect(Object.keys(rows[0]!.stats).every((k) => !k.startsWith('bonus_'))).toBe(true)
    // Sleepers WAS wird zu ESPNs WSH
    expect(rows.find((r) => r.name === 'Jayden Daniels')?.team).toBe('WSH')
  })

  it('benennt Team-Defenses nach dem Team', () => {
    const rows = normalizeFantasyRows(season.def, 'DEF')
    expect(rows[0]).toMatchObject({ name: 'Minnesota Vikings', team: 'MIN', playerId: 'MIN' })
  })

  it('lässt Zeilen ohne Einsatz weg', () => {
    expect(normalizeFantasyRows(season.wr_empty, 'WR')).toHaveLength(0)
  })
})

describe('Sleeper-Requests', () => {
  it('leitet die Statistik-Saison aus dem NFL-Status ab', async () => {
    mockFetch({ '/v1/state/nfl': state })
    const s = await fetchSleeperState()
    expect(s).toMatchObject({ season: 2026, week: 14, displayWeek: 13, seasonType: 'regular', statsSeason: 2026 })
  })

  it('nutzt in der Offseason die vergangene Saison', async () => {
    mockFetch({ '/v1/state/nfl': { ...state, season_type: 'off', season: '2027', previous_season: '2026' } })
    expect((await fetchSleeperState()).statsSeason).toBe(2026)
  })

  it('normalisiert einen Spieler inkl. metrischer Maße', async () => {
    mockFetch({ '/v1/players/nfl/4881': player })
    const p = await fetchSleeperPlayer('4881')
    expect(p).toMatchObject({ name: 'Lamar Jackson', team: 'BAL', position: 'QB', heightCm: 188, weightKg: 93, espnId: '3916387' })
    expect(p?.injuryStatus).toBe('IR')
  })

  it('liefert null für unbekannte Spieler (404)', async () => {
    mockFetch({})
    expect(await fetchSleeperPlayer('999999')).toBeNull()
  })

  it('baut den Gamelog nur aus Wochen mit Einsatz', async () => {
    mockFetch({ 'grouping=week': gamelog, '/stats/nfl/player/4881': playerSeason })
    const log = await fetchFantasyGameLog('4881', 2026)
    // Woche 8: ein Snap ohne Punkte zählt; Wochen 9–12 nur "aktiv" (nicht gespielt) nicht
    expect(log.weeks.map((w) => w.week)).toEqual([1, 2, 3, 4, 8])
    expect(log.weeks[4]!.pts.ppr).toBe(0)
    expect(log.weeks[0]).toMatchObject({ week: 1, opponent: 'IND', team: 'BAL' })
    expect(log.weeks[0]!.pts.ppr).toBeCloseTo(24.96)
    expect(log.totals.posRank.ppr).toBe(32)
  })
})

describe('Namensabgleich', () => {
  it('ignoriert Akzente, Satzzeichen und Namenszusätze', () => {
    expect(normalizeName('Kenneth Walker III')).toBe('kenneth walker')
    expect(normalizeName("Ja'Marr Chase")).toBe('ja marr chase')
    expect(normalizeName('Amon-Ra St. Brown')).toBe('amon ra st brown')
    expect(normalizeName('José Ramírez Jr.')).toBe('jose ramirez')
  })

  it('findet den passenden Sleeper-Spieler, bei Namensgleichheit über das Team', () => {
    const rows = normalizeFantasyRows(season.qb, 'QB')
    expect(findFantasyMatch(rows, 'Joe Burrow')?.playerId).toBe(rows[0]!.playerId)
    expect(findFantasyMatch(rows, 'Unbekannt')).toBeUndefined()
  })
})

describe('sleeperHeadshot', () => {
  it('liefert Fotos nur für Spieler, nicht für Team-Defenses', () => {
    expect(sleeperHeadshot('4881')).toContain('/4881.jpg')
    expect(sleeperHeadshot('MIN')).toBeUndefined()
  })
})
