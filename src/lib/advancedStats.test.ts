import { describe, expect, it } from 'vitest'
import type { AdvancedSeasonStats, AdvancedStats, AdvancedTeamStats } from '../api/types'
import {
  ADVANCED_METRICS,
  advancedAsOf,
  advancedRank,
  advancedSeason,
  directionFor,
  formatAdvanced,
  metricsFor,
  sourceUsed,
} from './advancedStats'

const metric = (key: string) => ADVANCED_METRICS.find((m) => m.key === key)!

function team(teamId: string, off: Partial<AdvancedTeamStats['off']>, def: Partial<AdvancedTeamStats['def']> = {}): AdvancedTeamStats {
  const base = { plays: 100, dropbacks: 60, rushes: 40, rzDrives: 10 }
  return { teamId, games: 10, off: { ...base, ...off }, def: { ...base, ...def } }
}

function season(...teams: AdvancedTeamStats[]): AdvancedSeasonStats {
  return { seasonType: 2, throughWeek: 13, games: 193, teams }
}

describe('Advanced-Stats-Katalog', () => {
  it('formatiert EPA, Quoten und Abweichungen deutsch', () => {
    expect(formatAdvanced(metric('epa'), 0.1123)).toBe('+0,11')
    expect(formatAdvanced(metric('epa'), -0.0808)).toBe('−0,08')
    expect(formatAdvanced(metric('sr'), 0.4868)).toBe('48,7 %')
    expect(formatAdvanced(metric('sr'), 0.4868, false)).toBe('48,7')
    expect(formatAdvanced(metric('cpoe'), 0.0113)).toBe('+1,1 %')
    expect(formatAdvanced(metric('proe'), -0.0452, false)).toBe('−4,5')
    expect(formatAdvanced(metric('paRate'), 0.2823)).toBe('28,2 %')
    expect(formatAdvanced(metric('avgRushers'), 4.3383)).toBe('4,34')
    expect(formatAdvanced(metric('avgRushers'), 4.3)).toBe('4,30')
    expect(formatAdvanced(metric('pressureRate'), 0.2341)).toBe('23,4 %')
    expect(formatAdvanced(metric('timeToThrow'), 2.8312)).toBe('2,83 s')
    expect(formatAdvanced(metric('timeToThrow'), 2.8, false)).toBe('2,80')
    expect(formatAdvanced(metric('epa'), undefined)).toBe('–')
  })

  it('spiegelt die Wertung für die Defense', () => {
    expect(directionFor(metric('epa'), 'off')).toBe(true)
    expect(directionFor(metric('epa'), 'def')).toBe(false)
    // Sacks: für die Offense schlecht, für die Defense gut
    expect(directionFor(metric('sackRate'), 'off')).toBe(false)
    expect(directionFor(metric('sackRate'), 'def')).toBe(true)
    expect(directionFor(metric('proe'), 'off')).toBeNull()
    // Pressure: wenig für die Offense gut, viel für die Defense
    expect(directionFor(metric('pressureRate'), 'off')).toBe(false)
    expect(directionFor(metric('pressureRate'), 'def')).toBe(true)
    expect(directionFor(metric('sacksPerPressure'), 'def')).toBe(true)
    expect(directionFor(metric('timeToThrow'), 'off')).toBeNull()
    // Tendenzen: Quoten ohne Wertung, EPA mit – bei der Defense ist weniger zugelassenes EPA besser
    expect(directionFor(metric('blitzRate'), 'def')).toBeNull()
    expect(directionFor(metric('paEpa'), 'off')).toBe(true)
    expect(directionFor(metric('blitzEpa'), 'def')).toBe(false)
  })

  it('teilt die Kennzahlen in Effizienz und Tendenzen', () => {
    const keys = (...args: Parameters<typeof metricsFor>) => metricsFor(...args).map((m) => m.key)
    const pbp = ['epa', 'sr', 'passEpa', 'passSr', 'rushEpa', 'rushSr', 'explosive', 'cpoe', 'rzTd', 'sackRate']
    expect(keys('off', 'efficiency')).toEqual([...pbp, 'pressureRate', 'sacksPerPressure'])
    expect(keys('def', 'efficiency')).toEqual(keys('off', 'efficiency'))
    expect(keys('off', 'tendency')).toEqual([
      'proe',
      'timeToThrow',
      'paRate',
      'paEpa',
      'noPaEpa',
      'motionRate',
      'underCenterRate',
      'noHuddleRate',
      'screenRate',
      'rpoRate',
    ])
    expect(keys('def', 'tendency')).toEqual(['blitzRate', 'blitzEpa', 'noBlitzEpa', 'avgRushers', 'boxRate'])
    expect(new Set(ADVANCED_METRICS.map((m) => m.key)).size).toBe(ADVANCED_METRICS.length)
  })

  it('zeigt Kennzahlen aus Zusatzquellen nur, wenn es Werte gibt', () => {
    const keys = (...args: Parameters<typeof metricsFor>) => metricsFor(...args).map((m) => m.key)
    const pbpOnly = season(team('1', { epa: 0.1, proe: 0.02 }, { epa: -0.1 }), team('2', { epa: 0 }))
    expect(keys('off', 'efficiency', pbpOnly)).toHaveLength(10)
    expect(keys('off', 'tendency', pbpOnly)).toEqual(['proe'])
    expect(keys('def', 'tendency', pbpOnly)).toEqual([])
    // Ein Team mit Werten genügt, die anderen bekommen dann einen Strich
    const all = season(
      team('1', { pressureRate: 0.2, sacksPerPressure: 0.25, timeToThrow: 2.8, paRate: 0.3 }, { pressureRate: 0.3, sacksPerPressure: 0.2, blitzRate: 0.25 }),
      team('2', { epa: 0 }),
    )
    expect(keys('off', 'efficiency', all).slice(-2)).toEqual(['pressureRate', 'sacksPerPressure'])
    expect(keys('def', 'efficiency', all).slice(-2)).toEqual(['pressureRate', 'sacksPerPressure'])
    expect(keys('off', 'tendency', all)).toEqual(['proe', 'timeToThrow', 'paRate'])
    expect(keys('def', 'tendency', all)).toEqual(['blitzRate'])
  })

  it('erkennt, welche Zusatzquellen Werte geliefert haben', () => {
    const none = season(team('1', { epa: 0.1 }))
    expect(['ftn', 'pfr', 'ngs'].filter((s) => sourceUsed(none, s as 'ftn'))).toEqual([])
    expect(sourceUsed(season(team('1', { paRate: 0.3 })), 'ftn')).toBe(true)
    // Defense-Kennzahlen zählen auf ihrer eigenen Seite
    expect(sourceUsed(season(team('1', {}, { blitzRate: 0.3 })), 'ftn')).toBe(true)
    expect(sourceUsed(season(team('1', { pressureRate: 0.2 })), 'pfr')).toBe(true)
    expect(sourceUsed(season(team('1', { pressureRate: 0.2 })), 'ngs')).toBe(false)
    expect(sourceUsed(season(team('1', { timeToThrow: 2.7 })), 'ngs')).toBe(true)
  })

  it('vergibt Ränge je nach Seite', () => {
    const teams = [team('1', { epa: 0.2 }, { epa: 0.05 }), team('2', { epa: -0.1 }, { epa: -0.1 }), team('3', {}, { epa: 0 })]
    expect(advancedRank(teams, '1', metric('epa'), 'off')).toBe(1)
    expect(advancedRank(teams, '2', metric('epa'), 'off')).toBe(2)
    expect(advancedRank(teams, '3', metric('epa'), 'off')).toBeUndefined()
    // Defense: weniger zugelassene EPA ist besser
    expect(advancedRank(teams, '2', metric('epa'), 'def')).toBe(1)
    expect(advancedRank(teams, '1', metric('epa'), 'def')).toBe(3)
  })

  it('liefert Werte nur für die passende Saison', () => {
    const data: AdvancedStats = {
      season: 2026,
      seasonTypes: [{ seasonType: 2, throughWeek: 13, games: 193, teams: [] }],
    }
    expect(advancedSeason(data, 2, 2026)?.throughWeek).toBe(13)
    expect(advancedSeason(data, 2, undefined)?.throughWeek).toBe(13)
    expect(advancedSeason(data, 2, 2027)).toBeUndefined()
    expect(advancedSeason(data, 3, 2026)).toBeUndefined()
    expect(advancedAsOf(data.seasonTypes[0]!)).toBe('Regular Season bis Woche 13')
    expect(advancedAsOf({ ...data.seasonTypes[0]!, seasonType: 3 })).toBe('Playoffs')
  })
})
