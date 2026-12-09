import { describe, expect, it } from 'vitest'
import rosterRaw from '../api/__fixtures__/roster.json'
import { normalizeRoster } from '../api/normalize'
import type { RosterPlayer } from '../api/types'
import { groupRosterByPosition, positionGroupKey } from './roster'

const player = (id: string, position: string, jersey?: string): RosterPlayer => ({ id, name: `Spieler ${id}`, position, jersey })

describe('groupRosterByPosition', () => {
  it('gruppiert den aktiven Kader nach Position, Reserve-Listen bleiben am Ende', () => {
    const groups = groupRosterByPosition(normalizeRoster(rosterRaw, '12').groups)
    expect(groups.map((g) => g.key)).toEqual(['WR', 'OL', 'DL', 'LB', 'ST', 'injuredReserveOrOut', 'practiceSquad'])
    expect(groups.find((g) => g.key === 'WR')).toMatchObject({ label: 'Wide Receivers' })
    expect(groups.find((g) => g.key === 'ST')!.players.map((p) => p.position)).toEqual(['PK', 'P', 'LS'])
    expect(groups.find((g) => g.key === 'injuredReserveOrOut')!.players.map((p) => p.position)).toEqual(['WR', 'TE', 'LB'])
  })

  it('sortiert innerhalb einer Gruppe nach Position, dann Trikotnummer', () => {
    const groups = groupRosterByPosition([
      { key: 'offense', label: 'Offense', players: [player('1', 'C', '60'), player('2', 'G', '70'), player('3', 'OT', '79'), player('4', 'OT', '72'), player('5', 'OT')] },
    ])
    expect(groups).toHaveLength(1)
    expect(groups[0]!.players.map((p) => p.id)).toEqual(['4', '3', '5', '2', '1'])
  })

  it('fasst Spieler aus mehreren Einheiten zusammen und sammelt Unbekanntes unter "Sonstige"', () => {
    const groups = groupRosterByPosition([
      { key: 'offense', label: 'Offense', players: [player('1', 'QB', '9'), player('2', 'ATH', '3')] },
      { key: 'defense', label: 'Defense', players: [player('3', 'QB', '2'), player('1', 'QB', '9')] },
    ])
    expect(groups.map((g) => [g.key, g.players.map((p) => p.id)])).toEqual([
      ['QB', ['3', '1']],
      ['OTHER', ['2']],
    ])
  })

  it('ordnet Positionskürzel ihrer Gruppe zu', () => {
    expect(positionGroupKey('G')).toBe('OL')
    expect(positionGroupKey('fb')).toBe('RB')
    expect(positionGroupKey('PK')).toBe('ST')
    expect(positionGroupKey('XYZ')).toBe('OTHER')
  })
})
