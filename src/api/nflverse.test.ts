import { describe, expect, it } from 'vitest'
import { normalizeAdvancedStats } from './nflverse'
import raw from './__fixtures__/advanced-stats.json'

describe('normalizeAdvancedStats', () => {
  const data = normalizeAdvancedStats(raw)

  it('liest Saison, Stand und Saisonteile', () => {
    expect(data.season).toBe(2026)
    expect(data.sourceUpdatedAt).toBe('2026-12-09T10:01:16.000Z')
    expect(data.seasonTypes).toHaveLength(1)
    expect(data.seasonTypes[0]).toMatchObject({ seasonType: 2, throughWeek: 13, games: 193 })
  })

  it('liest die Werte beider Seiten und verwirft unbekannte Teams', () => {
    const teams = data.seasonTypes[0]!.teams
    expect(teams.map((t) => t.teamId)).toEqual(['12', '13'])
    const kc = teams[0]!
    expect(kc.games).toBe(12)
    expect(kc.off).toMatchObject({ plays: 760, epa: 0.1123, sr: 0.4868, cpoe: 0.0113, proe: 0.0452 })
    expect(kc.def.epa).toBe(-0.0808)
    expect(kc.def.proe).toBeUndefined()
  })

  it('macht aus null keinen Wert und aus Unsinn keine Zahl', () => {
    const team = { games: 1, off: { plays: 0, epa: null, sr: 'viel' }, def: {} }
    const parsed = normalizeAdvancedStats({
      version: 1,
      season: 2026,
      seasonTypes: { '3': { throughWeek: 19, games: 1, teams: { '12': team } }, '1': { teams: { '12': team } } },
    })
    expect(parsed.seasonTypes.map((s) => s.seasonType)).toEqual([3])
    const off = parsed.seasonTypes[0]!.teams[0]!.off
    expect(off.epa).toBeUndefined()
    expect(off.sr).toBeUndefined()
    expect(parsed.seasonTypes[0]!.teams[0]!.def.plays).toBe(0)
  })

  it('lehnt ein fremdes Format ab', () => {
    expect(() => normalizeAdvancedStats({ version: 2 })).toThrow(/Unbekanntes Format/)
    expect(() => normalizeAdvancedStats('<!doctype html>')).toThrow(/Unbekanntes Format/)
  })
})
