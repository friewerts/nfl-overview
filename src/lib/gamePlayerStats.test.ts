import { describe, expect, it } from 'vitest'
import type { GamePlayerStats, GamePlayerTeam } from '../api/types'
import { categoryView, PLAYER_CATEGORIES } from './gamePlayerStats'

const [PASSING, RUSHING, RECEIVING, PASS_RUSH] = PLAYER_CATEGORIES

function team(teamId: string, overrides: Partial<GamePlayerTeam> = {}): GamePlayerTeam {
  return { teamId, passing: [], rushing: [], receiving: [], passRush: [], ...overrides }
}

function stats(away: GamePlayerTeam, home: GamePlayerTeam): GamePlayerStats {
  return { season: 2026, id: '2026_01_LV_KC', away, home }
}

const mahomes = { id: '3139477', name: 'Patrick Mahomes', dropbacks: 40, epa: 0.2512, epaTotal: 10.05, sr: 0.55, cpoe: 0.0434 }

describe('categoryView', () => {
  it('blendet Kategorien ohne Spieler aus', () => {
    const data = stats(team('13'), team('12', { passing: [mahomes] }))
    expect(categoryView(PASSING, data)).toBeDefined()
    expect(categoryView(RUSHING, data)).toBeUndefined()
    expect(categoryView(PASS_RUSH, data)).toBeUndefined()
  })

  it('zeigt Pressure und Time to Throw nur, wenn ein Quarterback eines der Teams Werte hat', () => {
    const without = categoryView(PASSING, stats(team('13'), team('12', { passing: [mahomes] })))!
    expect(without.columns.map((c) => c.key)).toEqual(['dropbacks', 'epa', 'epaTotal', 'sr', 'cpoe'])
    const withTtt = categoryView(PASSING, stats(team('13', { passing: [{ ...mahomes, name: 'Geno Smith', timeToThrow: 2.91 }] }), team('12', { passing: [mahomes] })))!
    expect(withTtt.columns.map((c) => c.key)).toContain('timeToThrow')
    expect(withTtt.columns.map((c) => c.key)).not.toContain('pressureRate')
  })
})

describe('Formatierung der Spalten', () => {
  const format = (category: (typeof PLAYER_CATEGORIES)[number], row: object) =>
    Object.fromEntries(category.columns.map((c) => [c.key, c.format(row as never)]))

  it('formatiert EPA mit Vorzeichen, Quoten in Prozent ohne Einheit und fehlende Werte als Strich', () => {
    expect(format(PASSING, { ...mahomes, timeToThrow: 2.834 })).toEqual({
      dropbacks: '40',
      epa: '+0,25',
      epaTotal: '+10,1',
      sr: '55,0',
      cpoe: '+4,3',
      pressureRate: '–',
      timeToThrow: '2,83',
    })
    expect(format(RECEIVING, { name: 'X', targets: 7, share: 0.2258, adot: 3.714, yac: 70, epa: -0.2686, epaTotal: -1.88, sr: 0.4286 })).toMatchObject({
      share: '22,6',
      adot: '3,7',
      epa: '−0,27',
      epaTotal: '−1,9',
    })
    // Screens: negative Air Yards mit demselben Minus wie die EPA
    expect(format(RECEIVING, { name: 'X', targets: 2, adot: -2.75, yac: 20 }).adot).toBe('−2,8')
  })

  it('schreibt halbe Sacks als Dezimalzahl', () => {
    expect(format(PASS_RUSH, { name: 'X', pressures: 3, sacks: 1.5, hurries: 0, hits: 1 })).toEqual({ pressures: '3', sacks: '1,5', hurries: '0', hits: '1' })
    expect(format(PASS_RUSH, { name: 'X', pressures: 2, sacks: 1, hurries: 1, hits: 0 }).sacks).toBe('1')
  })
})
