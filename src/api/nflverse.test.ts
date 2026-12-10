import { describe, expect, it } from 'vitest'
import { normalizeAdvancedStats, normalizeGameAdvancedStats, normalizeGamePlayerStats } from './nflverse'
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

describe('normalizeGameAdvancedStats', () => {
  const raw = {
    version: 1,
    season: 2026,
    generatedAt: '2026-12-10T05:00:00.000Z',
    games: {
      '2-13-12': {
        id: '2026_01_LV_KC',
        week: 1,
        away: { team: '13', off: { plays: 60, epa: -0.05, pressureRate: null }, def: { blitzRate: 0.31 } },
        home: { team: '12', off: { plays: 64, epa: 0.21, timeToThrow: 2.71 }, def: { blitzRate: null } },
      },
      // unbekanntes Team: fällt weg
      '2-99-12': { id: '2026_02_XYZ_KC', away: { team: '99', off: {}, def: {} }, home: { team: '12', off: {}, def: {} } },
    },
  }

  it('liest die Spiele mit Offense und Blitz-Quote der Defense', () => {
    const data = normalizeGameAdvancedStats(raw)
    expect(data.season).toBe(2026)
    expect(Object.keys(data.games)).toEqual(['2-13-12'])
    const game = data.games['2-13-12']!
    expect(game.id).toBe('2026_01_LV_KC')
    expect(game.away).toMatchObject({ teamId: '13', off: { plays: 60, epa: -0.05 }, def: { blitzRate: 0.31 } })
    expect(game.away.off.pressureRate).toBeUndefined()
    expect(game.home.off.timeToThrow).toBe(2.71)
    expect(game.home.def.blitzRate).toBeUndefined()
  })

  it('lehnt ein fremdes Format ab', () => {
    expect(() => normalizeGameAdvancedStats({ version: 2, games: {} })).toThrow(/Unbekanntes Format/)
  })
})

describe('normalizeGamePlayerStats', () => {
  const raw = {
    version: 1,
    season: 2026,
    id: '2026_01_LV_KC',
    week: 1,
    away: {
      team: '13',
      passing: [{ id: '4432577', name: 'Geno Smith', dropbacks: 38, epa: -0.12, epaTotal: -4.5, sr: 0.41, cpoe: 0.02, pressureRate: null, timeToThrow: null }],
      rushing: [],
      receiving: [{ id: null, name: 'Rookie', targets: 3, share: 0.1, adot: null, yac: 12, epa: 0.2, epaTotal: 0.6, sr: 0.67 }],
      passRush: [{ id: '3051909', name: 'Maxx Crosby', pressures: 6, sacks: 1.5, hurries: 3, hits: 1 }],
    },
    home: {
      team: '12',
      passing: [{ name: 'Patrick Mahomes', dropbacks: 40, epa: 0.25, epaTotal: 10, sr: 0.55, cpoe: 0.04, pressureRate: 0.3, timeToThrow: 2.8 }, { dropbacks: 1 }],
      rushing: [{ id: '4361529', name: 'Isiah Pacheco', rushes: 18, epa: 0.05, epaTotal: 0.9, sr: 0.5, long: 2 }],
      // ältere Datei ohne Pass-Rusher
      receiving: [],
    },
  }

  it('liest beide Teams mit Spielern; fehlende Werte werden undefined, Einträge ohne Namen fallen weg', () => {
    const data = normalizeGamePlayerStats(raw)
    expect(data).toMatchObject({ season: 2026, id: '2026_01_LV_KC' })
    expect(data.away.teamId).toBe('13')
    expect(data.away.passing[0]).toMatchObject({ id: '4432577', name: 'Geno Smith', dropbacks: 38, epa: -0.12 })
    expect(data.away.passing[0]!.pressureRate).toBeUndefined()
    expect(data.away.receiving[0]).toMatchObject({ id: undefined, name: 'Rookie', targets: 3, adot: undefined, yac: 12 })
    expect(data.away.passRush[0]).toEqual({ id: '3051909', name: 'Maxx Crosby', pressures: 6, sacks: 1.5, hurries: 3, hits: 1 })
    expect(data.home.passing).toHaveLength(1)
    expect(data.home.passing[0]!.id).toBeUndefined()
    expect(data.home.passRush).toEqual([])
  })

  it('lehnt fremde Formate und unbekannte Teams ab', () => {
    expect(() => normalizeGamePlayerStats({ ...raw, version: 2 })).toThrow(/Unbekanntes Format/)
    expect(() => normalizeGamePlayerStats({ ...raw, away: { ...raw.away, team: '99' } })).toThrow(/unvollständig/)
  })
})
