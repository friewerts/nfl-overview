import { describe, expect, it } from 'vitest'
import type { AdvancedStats, AdvancedTeamStats } from '../api/types'
import {
  ADVANCED_METRICS,
  advancedAsOf,
  advancedRank,
  advancedSeason,
  directionFor,
  formatAdvanced,
  hasFtn,
  metricsFor,
} from './advancedStats'

const metric = (key: string) => ADVANCED_METRICS.find((m) => m.key === key)!

function team(teamId: string, off: Partial<AdvancedTeamStats['off']>, def: Partial<AdvancedTeamStats['def']> = {}): AdvancedTeamStats {
  const base = { plays: 100, dropbacks: 60, rushes: 40, rzDrives: 10 }
  return { teamId, games: 10, off: { ...base, ...off }, def: { ...base, ...def } }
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
    expect(formatAdvanced(metric('epa'), undefined)).toBe('–')
  })

  it('spiegelt die Wertung für die Defense', () => {
    expect(directionFor(metric('epa'), 'off')).toBe(true)
    expect(directionFor(metric('epa'), 'def')).toBe(false)
    // Sacks: für die Offense schlecht, für die Defense gut
    expect(directionFor(metric('sackRate'), 'off')).toBe(false)
    expect(directionFor(metric('sackRate'), 'def')).toBe(true)
    expect(directionFor(metric('proe'), 'off')).toBeNull()
    // Tendenzen: Quoten ohne Wertung, EPA mit – bei der Defense ist weniger zugelassenes EPA besser
    expect(directionFor(metric('blitzRate'), 'def')).toBeNull()
    expect(directionFor(metric('paEpa'), 'off')).toBe(true)
    expect(directionFor(metric('blitzEpa'), 'def')).toBe(false)
  })

  it('teilt die Kennzahlen in Effizienz und Tendenzen', () => {
    const keys = (...args: Parameters<typeof metricsFor>) => metricsFor(...args).map((m) => m.key)
    expect(keys('off', 'efficiency')).toEqual(['epa', 'sr', 'passEpa', 'passSr', 'rushEpa', 'rushSr', 'explosive', 'cpoe', 'rzTd', 'sackRate'])
    expect(keys('def', 'efficiency')).toEqual(keys('off', 'efficiency'))
    // PROE kommt aus den Play-by-Play-Daten, der Rest nur mit FTN-Charting
    expect(keys('off', 'tendency')).toEqual(['proe'])
    expect(keys('off', 'tendency', { ftn: true })).toEqual([
      'proe',
      'paRate',
      'paEpa',
      'noPaEpa',
      'motionRate',
      'underCenterRate',
      'noHuddleRate',
      'screenRate',
      'rpoRate',
    ])
    expect(keys('def', 'tendency')).toEqual([])
    expect(keys('def', 'tendency', { ftn: true })).toEqual(['blitzRate', 'blitzEpa', 'noBlitzEpa', 'avgRushers', 'boxRate'])
    expect(new Set(ADVANCED_METRICS.map((m) => m.key)).size).toBe(ADVANCED_METRICS.length)
  })

  it('erkennt, ob FTN-Charting vorliegt', () => {
    const base = { seasonType: 2, throughWeek: 13, games: 193, teams: [] }
    expect(hasFtn(undefined)).toBe(false)
    expect(hasFtn(base)).toBe(false)
    expect(hasFtn({ ...base, ftnGames: 0 })).toBe(false)
    expect(hasFtn({ ...base, ftnGames: 180 })).toBe(true)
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
