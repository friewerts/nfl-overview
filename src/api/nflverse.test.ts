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

  it('liest die Tendenzen aus dem FTN-Charting', () => {
    expect(data.ftnUpdatedAt).toBe('2026-12-09T06:00:55.000Z')
    expect(data.seasonTypes[0]!.ftnGames).toBe(193)
    const kc = data.seasonTypes[0]!.teams[0]!
    expect(kc.off).toMatchObject({ charted: 760, paRate: 0.2823, paEpa: 0.2322, motionRate: 0.5553, rpoRate: 0.1026 })
    expect(kc.def).toMatchObject({ charted: 777, blitzRate: 0.2702, blitzEpa: -0.0648, avgRushers: 4.3383, boxRate: 0.0195 })
    expect(kc.def.paRate).toBeUndefined()
  })

  it('liest Pressures und Time to Throw', () => {
    expect(data.seasonTypes[0]!.pressureGames).toBe(192)
    const [kc, lv] = data.seasonTypes[0]!.teams
    expect(kc!.off).toMatchObject({ pressureRate: 0.1946, sacksPerPressure: 0.1628, timeToThrow: 2.7125 })
    expect(kc!.def).toMatchObject({ pressureRate: 0.1909, sacksPerPressure: 0.2976 })
    expect(kc!.def.timeToThrow).toBeUndefined()
    expect(lv!.off.timeToThrow).toBe(2.9354)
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
    // ohne FTN-Charting keine Tendenzen
    expect(parsed.ftnUpdatedAt).toBeUndefined()
    expect(parsed.seasonTypes[0]!.ftnGames).toBeUndefined()
    expect(off.charted).toBeUndefined()
    expect(off.paRate).toBeUndefined()
    // ohne Pressures und Next Gen Stats auch keine Werte daraus
    expect(parsed.seasonTypes[0]!.pressureGames).toBeUndefined()
    expect(off.pressureRate).toBeUndefined()
    expect(off.timeToThrow).toBeUndefined()
  })

  it('lehnt ein fremdes Format ab', () => {
    expect(() => normalizeAdvancedStats({ version: 2 })).toThrow(/Unbekanntes Format/)
    expect(() => normalizeAdvancedStats('<!doctype html>')).toThrow(/Unbekanntes Format/)
  })
})
