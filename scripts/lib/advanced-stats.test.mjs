import { describe, expect, it } from 'vitest'
import {
  COLUMNS,
  createAggregator,
  createCsvParser,
  createPlayParser,
  createTeamResolver,
  currentSeason,
} from './advanced-stats.mjs'

function parseAll(text, chunkSize = text.length) {
  const records = []
  const parser = createCsvParser((r) => records.push(r))
  for (let i = 0; i < text.length; i += chunkSize) parser.push(text.slice(i, i + chunkSize))
  parser.end()
  return records
}

describe('createCsvParser', () => {
  const text =
    'id,desc,yards\r\n' +
    '1,"(15:00) J.Allen pass short left to K.Coleman, 7 yards",7\r\n' +
    '2,"He said ""go""",\n' +
    '3,"two\nlines",-3\n' +
    '\n' +
    '4,,0'

  const expected = [
    ['id', 'desc', 'yards'],
    ['1', '(15:00) J.Allen pass short left to K.Coleman, 7 yards', '7'],
    ['2', 'He said "go"', ''],
    ['3', 'two\nlines', '-3'],
    ['4', '', '0'],
  ]

  it('liest Anführungszeichen, Kommas, Zeilenumbrüche im Feld, CRLF und leere Felder', () => {
    expect(parseAll(text)).toEqual(expected)
  })

  it('liefert unabhängig vom Zuschnitt der Stücke dasselbe Ergebnis', () => {
    for (let size = 1; size <= 12; size++) expect(parseAll(text, size)).toEqual(expected)
  })

  it('schließt eine letzte Zeile mit leerem Schlussfeld ab', () => {
    expect(parseAll('a,b\n1,')).toEqual([
      ['a', 'b'],
      ['1', ''],
    ])
  })
})

describe('createPlayParser', () => {
  it('ordnet die Spalten über die Kopfzeile zu', () => {
    const header = ['desc', ...[...COLUMNS].reverse()]
    const values = { desc: '"pass, deep"', posteam: 'KC', defteam: 'LV', epa: '0.5' }
    const row = header.map((name) => values[name] ?? '')
    const plays = []
    const parser = createPlayParser((p) => plays.push(p))
    parser.push(`${header.join(',')}\n${row.join(',')}\n`)
    parser.end()
    expect(plays).toHaveLength(1)
    expect(plays[0]).toMatchObject({ posteam: 'KC', defteam: 'LV', epa: '0.5', season: '' })
    expect(plays[0]).not.toHaveProperty('desc')
  })

  it('bricht ab, wenn eine benötigte Spalte fehlt', () => {
    const parser = createPlayParser(() => {})
    expect(() => parser.push('game_id,posteam\n')).toThrow(/Spalten fehlen.*defteam/)
  })
})

describe('createTeamResolver', () => {
  const resolve = createTeamResolver([
    { id: '12', abbr: 'KC' },
    { id: '14', abbr: 'LAR' },
    { id: '28', abbr: 'WSH' },
  ])

  it('übersetzt nflverse-Kürzel in ESPN-IDs', () => {
    expect(resolve('KC')).toBe('12')
    expect(resolve('LA')).toBe('14')
    expect(resolve('WAS')).toBe('28')
    expect(resolve('XYZ')).toBeUndefined()
  })
})

describe('currentSeason', () => {
  it('wechselt im September auf die neue Saison', () => {
    expect(currentSeason(new Date('2026-12-09T12:00:00Z'))).toBe(2026)
    expect(currentSeason(new Date('2027-02-10T12:00:00Z'))).toBe(2026)
    expect(currentSeason(new Date('2026-08-31T23:00:00Z'))).toBe(2025)
    expect(currentSeason(new Date('2026-09-01T00:00:00Z'))).toBe(2026)
  })
})

/* ------------------------------------------------------------------ */

const resolve = createTeamResolver([
  { id: '12', abbr: 'KC' },
  { id: '13', abbr: 'LV' },
  { id: '28', abbr: 'WSH' },
])

/** Ein Play mit neutralen Vorgaben; nur die Abweichungen werden angegeben */
function play(overrides) {
  return {
    game_id: '2026_01_LV_KC',
    season: '2026',
    season_type: 'REG',
    week: '1',
    posteam: 'KC',
    defteam: 'LV',
    play_type: 'pass',
    pass: '0',
    rush: '0',
    two_point_attempt: '0',
    epa: 'NA',
    yards_gained: '0',
    sack: '0',
    cpoe: 'NA',
    xpass: 'NA',
    wp: '0.5',
    down: '3',
    half_seconds_remaining: '900',
    yardline_100: '75',
    fixed_drive: '1',
    fixed_drive_result: 'Punt',
    ...overrides,
  }
}

function aggregate(plays) {
  const aggregator = createAggregator(resolve)
  for (const p of plays) aggregator.add(p)
  return { aggregator, data: aggregator.result({ season: 2026, generatedAt: 'jetzt', sourceUpdatedAt: undefined }) }
}

describe('createAggregator', () => {
  const plays = [
    // Pass über 25 Yards, erfolgreich, explosiv, mit CPOE
    play({ pass: '1', epa: '1.2', yards_gained: '25', cpoe: '30' }),
    // Sack: Dropback, nicht erfolgreich
    play({ pass: '1', epa: '-1.6', yards_gained: '-7', sack: '1' }),
    // Unvollständiger Pass mit CPOE
    play({ pass: '1', epa: '-0.6', cpoe: '-50' }),
    // Lauf über 12 Yards: explosiv
    play({ play_type: 'run', rush: '1', epa: '0.8', yards_gained: '12' }),
    // Scramble über 8 Yards: zählt als Dropback, aber nicht explosiv (Lauf-Schwelle 10)
    play({ play_type: 'run', pass: '1', epa: '0.4', yards_gained: '8' }),
    // Durch Strafe aufgehobener Pass: zählt für EPA, nicht als Spielzug
    play({ play_type: 'no_play', pass: '1', epa: '-0.4' }),
    // Kneel, Spike, 2-Point-Versuch, Play ohne EPA: zählen nicht
    play({ play_type: 'qb_kneel', epa: '-0.3' }),
    play({ play_type: 'qb_spike', epa: '-0.2' }),
    play({ pass: '1', two_point_attempt: '1', epa: '1.5', yardline_100: '2' }),
    play({ play_type: 'run', rush: '1', epa: 'NA' }),
    // Preseason wird ignoriert
    play({ season_type: 'PRE', pass: '1', epa: '3' }),
    // Neutrale Situation auf 1./2. Down für PROE: 1 Pass bei xpass 0.6, 1 Lauf bei xpass 0.4
    play({ week: '2', game_id: '2026_02_KC_WSH', defteam: 'WSH', pass: '1', epa: '0.1', xpass: '0.6', down: '1' }),
    play({ week: '2', game_id: '2026_02_KC_WSH', defteam: 'WSH', play_type: 'run', rush: '1', epa: '-0.1', xpass: '0.4', down: '2' }),
    // Nicht neutral (Siegchance 90 %): zählt nicht für PROE
    play({ week: '2', game_id: '2026_02_KC_WSH', defteam: 'WSH', pass: '1', epa: '0.1', xpass: '0.9', down: '1', wp: '0.9' }),
    // Red Zone: Drive 7 endet mit TD, Drive 9 mit Field Goal (zwei Snaps, ein Drive)
    play({ fixed_drive: '7', fixed_drive_result: 'Touchdown', yardline_100: '15', play_type: 'run', rush: '1', epa: '0.3', yards_gained: '4' }),
    play({ fixed_drive: '9', fixed_drive_result: 'Field goal', yardline_100: '18', play_type: 'run', rush: '1', epa: '-0.3', yards_gained: '1' }),
    play({ fixed_drive: '9', fixed_drive_result: 'Field goal', yardline_100: '17', play_type: 'field_goal' }),
    // Playoffs
    play({ season_type: 'POST', week: '19', game_id: '2027_19_LV_KC', play_type: 'run', rush: '1', epa: '0.2', yards_gained: '3' }),
  ]
  const { aggregator, data } = aggregate(plays)
  const reg = data.seasonTypes['2']
  const kc = reg.teams['12']

  it('fasst die Regular Season pro Team zusammen', () => {
    expect(data).toMatchObject({ version: 1, season: 2026, sourceUpdatedAt: null })
    expect(Object.keys(data.seasonTypes)).toEqual(['2', '3'])
    expect(reg).toMatchObject({ throughWeek: 2, games: 2 })
    expect(Object.keys(reg.teams)).toEqual(['12', '13', '28'])
    expect(kc.games).toBe(2)
    // alle Plays der Regular Season und Playoffs, auch die nicht gewerteten
    expect(aggregator.plays).toBe(17)
  })

  it('berechnet EPA und Success Rate über Dropbacks und Läufe', () => {
    // EPA-Plays: 1.2, -1.6, -0.6, 0.8, 0.4, -0.4, 0.1, -0.1, 0.1, 0.3, -0.3
    expect(kc.off.plays).toBe(11)
    expect(kc.off.epa).toBeCloseTo(-0.1 / 11, 4)
    expect(kc.off.sr).toBeCloseTo(6 / 11, 4)
    // Dropbacks: Pässe, Sack, Scramble, aufgehobener Pass
    expect(kc.off.dropbacks).toBe(7)
    expect(kc.off.passEpa).toBeCloseTo(-0.8 / 7, 4)
    expect(kc.off.passSr).toBeCloseTo(4 / 7, 4)
    expect(kc.off.rushes).toBe(4)
    expect(kc.off.rushEpa).toBeCloseTo(0.7 / 4, 4)
    expect(kc.off.rushSr).toBeCloseTo(2 / 4, 4)
  })

  it('zählt Explosive Plays, Sacks, CPOE und Red-Zone-Drives', () => {
    // Spielzüge ohne aufgehobene Plays: 3 Pässe, Lauf, Scramble, Lauf ohne EPA,
    // 3 Plays der neutralen Situation, 2 Red-Zone-Läufe = 11
    expect(kc.off.explosive).toBeCloseTo(2 / 11, 4)
    // Passversuche inkl. Sacks: 3 + 2 neutrale Pässe
    expect(kc.off.sackRate).toBeCloseTo(1 / 5, 4)
    expect(kc.off.cpoe).toBeCloseTo(-0.1, 4)
    expect(kc.off.rzDrives).toBe(2)
    expect(kc.off.rzTd).toBe(0.5)
  })

  it('berechnet PROE nur in neutralen Situationen auf frühen Downs', () => {
    // (1 Pass − (0.6 + 0.4) erwartet) / 2 Plays
    expect(kc.off.proe).toBe(0)
    expect(kc.def).not.toHaveProperty('proe')
  })

  it('spiegelt die Offense in der Defense des Gegners', () => {
    const lv = reg.teams['13']
    const wsh = reg.teams['28']
    expect(lv.def.plays + wsh.def.plays).toBe(kc.off.plays)
    expect(wsh.def.plays).toBe(3)
    expect(lv.def.rzDrives).toBe(2)
    expect(lv.off.plays).toBe(0)
    expect(lv.off.epa).toBeNull()
  })

  it('führt die Playoffs getrennt', () => {
    expect(data.seasonTypes['3']).toMatchObject({ throughWeek: 19, games: 1 })
    expect(data.seasonTypes['3'].teams['12'].off).toMatchObject({ plays: 1, epa: 0.2, sr: 1 })
  })

  it('merkt sich unbekannte Teams, statt sie zu zählen', () => {
    const { aggregator: a } = aggregate([play({ posteam: 'OAK', pass: '1', epa: '1' })])
    expect([...a.unknownTeams]).toEqual(['OAK'])
    expect(a.plays).toBe(0)
  })
})
