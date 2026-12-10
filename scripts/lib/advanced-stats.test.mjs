import { describe, expect, it } from 'vitest'
import {
  COLUMNS,
  FTN_COLUMNS,
  NGS_COLUMNS,
  PFR_COLUMNS,
  PFR_DEF_COLUMNS,
  ROSTER_COLUMNS,
  createAggregator,
  createCsvParser,
  createFtnIndex,
  createNgsIndex,
  createPassRushIndex,
  createPlayParser,
  createPressureIndex,
  createRosterIndex,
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
    play_id: '1',
    season: '2026',
    season_type: 'REG',
    week: '1',
    away_team: 'LV',
    home_team: 'KC',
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

function aggregate(plays, ftn) {
  const aggregator = createAggregator(resolve, { ftn })
  for (const p of plays) aggregator.add(p)
  return {
    aggregator,
    data: aggregator.result({ season: 2026, generatedAt: 'jetzt', sourceUpdatedAt: undefined, ftnUpdatedAt: 'gestern' }),
  }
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

  it('lässt Werte aus Zusatzquellen ohne die Quellen weg', () => {
    for (const key of ['ftn', 'pfr', 'ngs']) expect(data).not.toHaveProperty(key)
    expect(reg).not.toHaveProperty('ftnGames')
    expect(reg).not.toHaveProperty('pressureGames')
    for (const key of ['charted', 'paRate', 'pressureRate', 'sacksPerPressure', 'timeToThrow']) expect(kc.off).not.toHaveProperty(key)
    expect(kc.def).not.toHaveProperty('blitzRate')
  })
})

/* ------------------------------------------------------------------ */

/** CSV mit Kopfzeile; die Spalten stehen hinter einer fremden und in umgekehrter Reihenfolge */
function csv(columns, rows, defaults) {
  const header = ['extra', ...[...columns].reverse()]
  const lines = rows.map((row) => header.map((name) => ({ ...defaults, ...row })[name] ?? '').join(','))
  return `${[header.join(','), ...lines].join('\n')}\n`
}

function load(index, text) {
  index.push(text)
  index.end()
  return index
}

/** FTN-Charting mit neutralen Vorgaben */
function ftnIndex(rows) {
  const defaults = {
    nflverse_game_id: '2026_01_LV_KC',
    qb_location: 'S',
    n_defense_box: '6',
    is_no_huddle: 'FALSE',
    is_motion: 'FALSE',
    is_play_action: 'FALSE',
    is_screen_pass: 'FALSE',
    is_rpo: 'FALSE',
    n_blitzers: '0',
    n_pass_rushers: '4',
  }
  return load(createFtnIndex(), csv(FTN_COLUMNS, rows, defaults))
}

/** PFR-Advanced-Stats (pro QB und Spiel), Vorgabe: KC im Spiel gegen LV */
function pressureIndex(rows) {
  return load(createPressureIndex(), csv(PFR_COLUMNS, rows, { game_id: '2026_01_LV_KC', team: 'KC' }))
}

/** Next Gen Stats (pro QB und Woche), Vorgabe: KC in der Regular Season 2026 */
function ngsIndex(rows, resolveTeam = resolve) {
  return load(createNgsIndex(resolveTeam, 2026), csv(NGS_COLUMNS, rows, { season: '2026', season_type: 'REG', team_abbr: 'KC' }))
}

describe('createFtnIndex', () => {
  it('verknüpft über Spiel- und Play-ID, auch wenn die Play-ID als Dezimalzahl kommt', () => {
    const index = ftnIndex([{ nflverse_play_id: '40', is_play_action: 'TRUE', qb_location: 'U', n_blitzers: '1', n_pass_rushers: '5' }])
    expect(index.size).toBe(1)
    expect(index.get('2026_01_LV_KC', '40.0')).toEqual({
      qb: 'U',
      box: 6,
      noHuddle: false,
      motion: false,
      playAction: true,
      screen: false,
      rpo: false,
      rushers: 5,
      blitz: true,
    })
    expect(index.get('2026_02_KC_WSH', '40')).toBeUndefined()
  })

  it('verwirft unplausible Werte statt sie zu zählen', () => {
    const index = ftnIndex([
      // Tippfehler in den Daten: 56 Pass-Rusher, 52 Blitzer
      { nflverse_play_id: '1', n_blitzers: '52', n_pass_rushers: '56', n_defense_box: '0', qb_location: '0' },
      // mehr Blitzer als Pass-Rusher
      { nflverse_play_id: '2', n_blitzers: '6', n_pass_rushers: '5', n_defense_box: '12' },
      // ohne Game- oder Play-ID nicht zuzuordnen
      { nflverse_play_id: '' },
      { nflverse_game_id: '', nflverse_play_id: '3' },
    ])
    expect(index.size).toBe(2)
    expect(index.get('2026_01_LV_KC', '1')).toMatchObject({ qb: undefined, box: undefined, rushers: undefined, blitz: false })
    expect(index.get('2026_01_LV_KC', '2')).toMatchObject({ box: undefined, rushers: undefined, blitz: false })
  })

  it('bricht ab, wenn eine benötigte Spalte fehlt', () => {
    const index = createFtnIndex()
    expect(() => index.push('nflverse_game_id,nflverse_play_id,is_motion\n')).toThrow(/Spalten fehlen in der FTN-Charting-CSV.*qb_location/)
  })
})

describe('createAggregator mit FTN-Charting', () => {
  const ftn = ftnIndex([
    { nflverse_play_id: '10', is_play_action: 'TRUE', is_motion: 'TRUE', qb_location: 'U', n_blitzers: '1', n_pass_rushers: '5' },
    { nflverse_play_id: '11', is_screen_pass: 'TRUE', n_pass_rushers: '4' },
    { nflverse_play_id: '12', is_no_huddle: 'TRUE', n_blitzers: '52', n_pass_rushers: '56' },
    { nflverse_play_id: '13', is_rpo: 'TRUE', is_motion: 'TRUE', qb_location: 'U', n_defense_box: '8' },
    { nflverse_play_id: '14', qb_location: '0', n_defense_box: '7' },
    { nflverse_play_id: '15', qb_location: 'P', n_defense_box: '0' },
    { nflverse_play_id: '17', is_motion: 'TRUE' },
  ])
  const { data } = aggregate(
    [
      // gechartete Dropbacks: Play Action mit Blitz, Screen ohne Blitz, No Huddle mit Tippfehler beim Pass-Rush
      play({ play_id: '10.0', pass: '1', epa: '0.6' }),
      play({ play_id: '11', pass: '1', epa: '-0.4' }),
      play({ play_id: '12', pass: '1', epa: '0.2' }),
      // gechartete Läufe: RPO gegen 8 Mann in der Box, unbekannte QB-Position, unplausible Box
      play({ play_id: '13', play_type: 'run', rush: '1', epa: '0.3' }),
      play({ play_id: '14', play_type: 'run', rush: '1', epa: '-0.2' }),
      play({ play_id: '15', play_type: 'run', rush: '1', epa: '0.1' }),
      // ohne Charting
      play({ play_id: '16', pass: '1', epa: '1' }),
      // gechartet, aber kein EPA-Play
      play({ play_id: '17', play_type: 'qb_kneel', epa: '-0.3' }),
      // anderes Spiel mit derselben Play-ID wie oben: kein Charting
      play({ game_id: '2026_02_KC_WSH', week: '2', defteam: 'WSH', play_id: '10', pass: '1', epa: '0.5' }),
    ],
    ftn,
  )
  const reg = data.seasonTypes['2']
  const kc = reg.teams['12']
  const lv = reg.teams['13']

  it('vermerkt Quelle, Stand und die Spiele mit Charting', () => {
    expect(data.ftn).toEqual({ source: 'FTN Data via nflverse', license: 'CC BY-SA 4.0', updatedAt: 'gestern' })
    expect(reg).toMatchObject({ games: 2, ftnGames: 1 })
  })

  it('berechnet die Tendenzen der Offense über die gecharteten EPA-Plays', () => {
    expect(kc.off.plays).toBe(8)
    expect(kc.off.charted).toBe(6)
    expect(kc.off.paRate).toBeCloseTo(1 / 3, 4)
    expect(kc.off.paEpa).toBe(0.6)
    expect(kc.off.noPaEpa).toBeCloseTo(-0.1, 4)
    expect(kc.off.motionRate).toBeCloseTo(2 / 6, 4)
    // bekannte QB-Position bei 5 Plays, davon 2 unter Center
    expect(kc.off.underCenterRate).toBe(0.4)
    expect(kc.off.noHuddleRate).toBeCloseTo(1 / 6, 4)
    expect(kc.off.screenRate).toBeCloseTo(1 / 3, 4)
    expect(kc.off.rpoRate).toBeCloseTo(1 / 6, 4)
    expect(kc.off).not.toHaveProperty('blitzRate')
  })

  it('berechnet Blitz und Box der Defense nur über plausible Werte', () => {
    expect(lv.def.charted).toBe(6)
    // 2 Dropbacks mit plausiblem Pass-Rush, einer davon mit Blitz
    expect(lv.def.blitzRate).toBe(0.5)
    expect(lv.def.blitzEpa).toBe(0.6)
    expect(lv.def.noBlitzEpa).toBe(-0.4)
    expect(lv.def.avgRushers).toBe(4.5)
    // 2 Läufe mit plausibler Box, einer gegen 8 Mann
    expect(lv.def.boxRate).toBe(0.5)
    expect(lv.def).not.toHaveProperty('paRate')
  })

  it('liefert ohne gecharteten Play null statt 0', () => {
    const wsh = reg.teams['28']
    expect(wsh.def.charted).toBe(0)
    expect(wsh.def).toMatchObject({ blitzRate: null, blitzEpa: null, avgRushers: null, boxRate: null })
    expect(lv.off).toMatchObject({ charted: 0, paRate: null, motionRate: null })
  })
})

describe('createPressureIndex', () => {
  it('summiert die Quarterbacks eines Teams pro Spiel', () => {
    const index = pressureIndex([
      { times_pressured: '8', times_sacked: '3' },
      // Backup-QB im selben Spiel
      { times_pressured: '2', times_sacked: '0' },
      { team: 'LV', times_pressured: '5', times_sacked: '1' },
    ])
    expect(index.size).toBe(2)
    expect(index.get('2026_01_LV_KC', 'KC')).toMatchObject({ pressured: 10, sacked: 3 })
    expect(index.get('2026_01_LV_KC', 'LV')).toMatchObject({ pressured: 5, sacked: 1 })
    expect(index.get('2026_02_KC_WSH', 'KC')).toBeUndefined()
  })

  it('verwirft Team-Spiele mit unplausiblen Werten ganz', () => {
    const index = pressureIndex([
      { times_pressured: '8', times_sacked: '3' },
      { times_pressured: 'NA', times_sacked: '0' },
      // Sacks sind Teil der Pressures – mehr Sacks als Pressures kann nicht sein
      { team: 'LV', times_pressured: '2', times_sacked: '3' },
    ])
    expect(index.get('2026_01_LV_KC', 'KC')).toBeUndefined()
    expect(index.get('2026_01_LV_KC', 'LV')).toBeUndefined()
  })

  it('bricht ab, wenn eine benötigte Spalte fehlt', () => {
    expect(() => createPressureIndex().push('game_id,team,times_sacked\n')).toThrow(/Spalten fehlen in der PFR-CSV.*times_pressured/)
  })
})

describe('createNgsIndex', () => {
  it('gewichtet die Wochenwerte nach Pässen – ohne Woche 0, andere Saisons und unplausible Werte', () => {
    const index = ngsIndex(
      [
        { week: '1', avg_time_to_throw: '2.5', attempts: '30' },
        { week: '2', avg_time_to_throw: '3.0', attempts: '10' },
        // Woche 0 enthält die Saisonwerte
        { week: '0', avg_time_to_throw: '9.0', attempts: '40' },
        { season: '2025', week: '1', avg_time_to_throw: '9.0', attempts: '40' },
        { week: '3', avg_time_to_throw: 'NA', attempts: '20' },
        { week: '4', avg_time_to_throw: '2.9', attempts: '0' },
        { season_type: 'POST', week: '19', avg_time_to_throw: '2.0', attempts: '20' },
        { team_abbr: 'LA', week: '1', avg_time_to_throw: '2.8', attempts: '25' },
        { team_abbr: 'XYZ', week: '1', avg_time_to_throw: '2.8', attempts: '25' },
      ],
      createTeamResolver([
        { id: '12', abbr: 'KC' },
        { id: '14', abbr: 'LAR' },
      ]),
    )
    expect(index.timeToThrow('2', '12')).toBeCloseTo((2.5 * 30 + 3 * 10) / 40, 6)
    expect(index.timeToThrow('3', '12')).toBe(2)
    expect(index.timeToThrow('2', '14')).toBeCloseTo(2.8, 6)
    expect(index.timeToThrow('2', '13')).toBeUndefined()
    expect([...index.unknownTeams]).toEqual(['XYZ'])
  })

  it('liefert die Time to Throw einer Woche – den Super Bowl führt NGS eine Woche später', () => {
    const index = ngsIndex([
      // zwei Quarterbacks in Woche 1
      { week: '1', avg_time_to_throw: '2.5', attempts: '30' },
      { week: '1', avg_time_to_throw: '3.0', attempts: '10' },
      { season_type: 'POST', week: '21', avg_time_to_throw: '2.6', attempts: '30' },
      { season_type: 'POST', week: '23', avg_time_to_throw: '2.9', attempts: '35' },
    ])
    expect(index.timeToThrowInWeek('2', 1, '12')).toBeCloseTo(2.625, 6)
    expect(index.timeToThrowInWeek('2', 2, '12')).toBeUndefined()
    expect(index.timeToThrowInWeek('3', 21, '12')).toBe(2.6)
    // Super Bowl: Woche 22 im Play-by-Play, 23 bei NGS
    expect(index.timeToThrowInWeek('3', 22, '12')).toBe(2.9)
    expect(index.timeToThrowInWeek('2', 22, '12')).toBeUndefined()
  })
})

describe('createAggregator mit Pressures und Time to Throw', () => {
  const pfr = pressureIndex([
    // KC-Offense gegen LV: 2 Pressures, einer davon ein Sack
    { times_pressured: '2', times_sacked: '1' },
    // LV-Offense: 1 Pressure ohne Sack
    { team: 'LV', times_pressured: '1', times_sacked: '0' },
  ])
  const ngs = ngsIndex([{ week: '1', avg_time_to_throw: '2.75', attempts: '30' }])
  const aggregator = createAggregator(resolve, { pfr, ngs })
  const plays = [
    // KC: 4 tatsächlich gelaufene Dropbacks (2 Pässe, Sack, Scramble), dazu ein aufgehobener Pass und ein Lauf
    play({ pass: '1', epa: '0.5' }),
    play({ pass: '1', epa: '0.2' }),
    play({ pass: '1', epa: '-1.5', sack: '1' }),
    play({ play_type: 'run', pass: '1', epa: '0.3' }),
    play({ play_type: 'no_play', pass: '1', epa: '-0.4' }),
    play({ play_type: 'run', rush: '1', epa: '0.1' }),
    // LV: 2 Dropbacks
    play({ posteam: 'LV', defteam: 'KC', pass: '1', epa: '0.1' }),
    play({ posteam: 'LV', defteam: 'KC', pass: '1', epa: '-0.1' }),
    // Spiel ohne PFR-Daten: zählt nicht für die Quote
    play({ game_id: '2026_02_KC_WSH', week: '2', defteam: 'WSH', pass: '1', epa: '0.4' }),
  ]
  for (const p of plays) aggregator.add(p)
  const data = aggregator.result({ season: 2026, generatedAt: 'jetzt', pfrUpdatedAt: 'gestern', ngsUpdatedAt: 'heute' })
  const reg = data.seasonTypes['2']
  const kc = reg.teams['12']
  const lv = reg.teams['13']

  it('vermerkt die Quellen und die Spiele mit Pressures', () => {
    expect(data.pfr).toEqual({ source: 'Pro Football Reference via nflverse', updatedAt: 'gestern' })
    expect(data.ngs).toEqual({ source: 'NFL Next Gen Stats via nflverse', updatedAt: 'heute' })
    expect(data).not.toHaveProperty('ftn')
    expect(reg).toMatchObject({ games: 2, pressureGames: 1 })
  })

  it('rechnet Pressures pro gelaufenem Dropback, nur in Spielen mit PFR-Daten', () => {
    expect(kc.off).toMatchObject({ pressureRate: 0.5, sacksPerPressure: 0.5 })
    expect(lv.def).toMatchObject({ pressureRate: 0.5, sacksPerPressure: 0.5 })
    expect(lv.off).toMatchObject({ pressureRate: 0.5, sacksPerPressure: 0 })
    expect(kc.def).toMatchObject({ pressureRate: 0.5, sacksPerPressure: 0 })
    expect(reg.teams['28'].def).toMatchObject({ pressureRate: null, sacksPerPressure: null })
  })

  it('übernimmt die Time to Throw nur für die Offense', () => {
    expect(kc.off.timeToThrow).toBe(2.75)
    expect(lv.off.timeToThrow).toBeNull()
    expect(kc.def).not.toHaveProperty('timeToThrow')
  })
})

describe('createAggregator pro Spiel', () => {
  const ftn = ftnIndex([
    // KC: Play Action mit Motion gegen Blitz; LV: Dropback ohne Blitz
    { nflverse_play_id: '1', is_play_action: 'TRUE', is_motion: 'TRUE', n_blitzers: '2', n_pass_rushers: '6' },
    { nflverse_play_id: '2' },
    { nflverse_play_id: '3' },
  ])
  const pfr = pressureIndex([{ times_pressured: '1', times_sacked: '0' }])
  const ngs = ngsIndex([
    { week: '1', avg_time_to_throw: '2.75', attempts: '30' },
    { week: '2', avg_time_to_throw: '3.1', attempts: '20' },
  ])
  const neutral = { down: '1', xpass: '0.6' }
  const plays = [
    // Woche 1, LV @ KC: KC mit zwei Dropbacks und einem Lauf in der Red Zone (TD-Drive)
    play({ play_id: '1', pass: '1', epa: '0.8', yards_gained: '22', cpoe: '20', ...neutral }),
    play({ play_id: '2', pass: '1', epa: '-0.4', ...neutral }),
    play({ play_id: '4', play_type: 'run', rush: '1', epa: '0.2', yardline_100: '5', fixed_drive: '2', fixed_drive_result: 'Touchdown' }),
    // LV: ein Dropback
    play({ play_id: '3', posteam: 'LV', defteam: 'KC', pass: '1', epa: '0.1' }),
    // Woche 2, KC @ WSH: zehn neutrale Pässe von KC – genug für PROE
    ...Array.from({ length: 10 }, (_, i) =>
      play({ game_id: '2026_02_KC_WSH', week: '2', away_team: 'KC', home_team: 'WSH', defteam: 'WSH', play_id: String(i + 1), pass: '1', epa: '0.1', ...neutral }),
    ),
    play({ game_id: '2026_02_KC_WSH', week: '2', away_team: 'KC', home_team: 'WSH', posteam: 'WSH', defteam: 'KC', play_type: 'run', rush: '1', epa: '0' }),
    // Spiel mit unbekanntem Heimteam: ohne Werte pro Spiel
    play({ game_id: '2026_03_KC_XYZ', week: '3', away_team: 'KC', home_team: 'XYZ', defteam: 'LV', pass: '1', epa: '0.3' }),
  ]

  function games(sources) {
    const aggregator = createAggregator(resolve, sources)
    for (const p of plays) aggregator.add(p)
    return aggregator.gameResult({ season: 2026, generatedAt: 'jetzt', ftnUpdatedAt: 'a', pfrUpdatedAt: 'b', ngsUpdatedAt: 'c' })
  }
  const data = games({ ftn, pfr, ngs })

  it('legt die Spiele unter Saisonteil, Gast- und Heimteam ab', () => {
    expect(data).toMatchObject({ version: 1, season: 2026, generatedAt: 'jetzt' })
    expect(data.pfr).toEqual({ source: 'Pro Football Reference via nflverse', updatedAt: 'b' })
    expect(Object.keys(data.games)).toEqual(['2-13-12', '2-12-28'])
    expect(data.games['2-13-12']).toMatchObject({ id: '2026_01_LV_KC', week: 1, away: { team: '13' }, home: { team: '12' } })
  })

  it('berechnet die Offense eines Spiels und von der Defense nur die Blitz-Quote', () => {
    const { home, away } = data.games['2-13-12']
    expect(home.off).toEqual({
      plays: 3,
      epa: 0.2,
      sr: 0.6667,
      dropbacks: 2,
      passEpa: 0.2,
      rushes: 1,
      rushEpa: 0.2,
      explosive: 0.3333,
      cpoe: 0.2,
      rzDrives: 1,
      rzTd: 1,
      // nur zwei neutrale Plays
      proe: null,
      pressureRate: 0.5,
      paRate: 0.5,
      motionRate: 0.5,
      timeToThrow: 2.75,
    })
    expect(away.def).toEqual({ blitzRate: 0.5 })
    expect(home.def).toEqual({ blitzRate: 0 })
    expect(away.off).toMatchObject({ plays: 1, epa: 0.1, pressureRate: null, timeToThrow: null })
  })

  it('rechnet PROE ab zehn neutralen Plays und die Time to Throw der Spielwoche', () => {
    const kc = data.games['2-12-28'].away.off
    expect(kc.proe).toBe(0.4)
    expect(kc.timeToThrow).toBe(3.1)
  })

  it('lässt Werte aus Zusatzquellen ohne die Quellen weg', () => {
    const plain = games({})
    expect(plain).not.toHaveProperty('ftn')
    expect(plain).not.toHaveProperty('ngs')
    expect(Object.keys(plain.games['2-13-12'].home.off)).not.toContain('pressureRate')
    expect(plain.games['2-13-12'].home.off).not.toHaveProperty('timeToThrow')
    expect(plain.games['2-13-12'].home.def).toEqual({})
  })
})

/** PFR-Advanced-Stats zur Defense, Vorgabe: LV-Verteidiger in LV @ KC */
function passRushIndex(rows) {
  const defaults = { game_id: '2026_01_LV_KC', team: 'LV', def_pressures: '0', def_sacks: '0', def_times_hurried: '0', def_times_hitqb: '0' }
  return load(createPassRushIndex(), csv(PFR_DEF_COLUMNS, rows, defaults))
}

function rosterIndex(rows) {
  return load(createRosterIndex(), csv(ROSTER_COLUMNS, rows, {}))
}

describe('Spielerquellen', () => {
  it('merkt sich die Pressures je Quarterback', () => {
    const index = pressureIndex([
      { pfr_player_id: 'MahoPa00', times_pressured: '8', times_sacked: '3' },
      { pfr_player_id: 'WentCa00', times_pressured: '2', times_sacked: '0' },
      { pfr_player_id: 'SmitGe00', times_pressured: 'NA', times_sacked: '0' },
    ])
    expect(index.quarterback('2026_01_LV_KC', 'MahoPa00')).toEqual({ pressured: 8, sacked: 3 })
    expect(index.quarterback('2026_01_LV_KC', 'WentCa00')).toEqual({ pressured: 2, sacked: 0 })
    expect(index.quarterback('2026_01_LV_KC', 'SmitGe00')).toBeUndefined()
    expect(index.quarterback('2026_02_KC_WSH', 'MahoPa00')).toBeUndefined()
  })

  it('liefert die Time to Throw je Quarterback und Woche', () => {
    const index = ngsIndex([
      { player_gsis_id: '00-0033873', week: '1', avg_time_to_throw: '2.5', attempts: '30' },
      { player_gsis_id: '00-0036264', week: '1', avg_time_to_throw: '3.0', attempts: '20' },
      { player_gsis_id: '00-0033873', season_type: 'POST', week: '23', avg_time_to_throw: '2.9', attempts: '35' },
    ])
    expect(index.playerTimeToThrow('2', 1, '00-0033873')).toBe(2.5)
    expect(index.playerTimeToThrow('2', 1, '00-0036264')).toBe(3)
    expect(index.playerTimeToThrow('2', 2, '00-0033873')).toBeUndefined()
    expect(index.playerTimeToThrow('3', 22, '00-0033873')).toBe(2.9)
  })

  it('liest die Pass-Rusher je Spiel und Team – ohne Nullzeilen und unplausible Werte', () => {
    const index = passRushIndex([
      { pfr_player_id: 'CrosMa00', pfr_player_name: 'Maxx Crosby', def_pressures: '6', def_sacks: '1.5', def_times_hurried: '3', def_times_hitqb: '1' },
      // nur in der Coverage: kein Pass-Rush-Wert
      { pfr_player_id: 'DeabNa00', pfr_player_name: 'Nate Hobbs' },
      { pfr_player_id: 'PoweMa00', pfr_player_name: 'Malcolm Koonce', def_pressures: 'NA' },
      { pfr_player_id: 'WilsTy00', pfr_player_name: 'Tyree Wilson', def_pressures: '2', def_sacks: '0.3' },
      { team: 'KC', pfr_player_id: 'JoneCh00', pfr_player_name: 'Chris Jones', def_pressures: '4', def_times_hurried: '4' },
    ])
    expect(index.size).toBe(2)
    expect(index.get('2026_01_LV_KC', 'LV')).toEqual([{ pfrId: 'CrosMa00', name: 'Maxx Crosby', pressures: 6, sacks: 1.5, hurries: 3, hits: 1 }])
    expect(index.get('2026_01_LV_KC', 'KC')).toHaveLength(1)
    expect(index.get('2026_02_KC_WSH', 'LV')).toBeUndefined()
  })

  it('ordnet GSIS- und PFR-IDs Name und ESPN-ID zu', () => {
    const index = rosterIndex([
      { gsis_id: '00-0033873', espn_id: '3139477', pfr_id: 'MahoPa00', full_name: 'Patrick Mahomes' },
      { gsis_id: '00-0039999', espn_id: '4999999.0', pfr_id: 'NA', full_name: 'Rookie Player' },
      { gsis_id: '00-0038888', espn_id: 'NA', pfr_id: '', full_name: 'Practice Squad' },
    ])
    expect(index.size).toBe(3)
    expect(index.byGsis('00-0033873')).toEqual({ name: 'Patrick Mahomes', espnId: '3139477', pfrId: 'MahoPa00' })
    expect(index.byPfr('MahoPa00')).toEqual({ name: 'Patrick Mahomes', espnId: '3139477', pfrId: 'MahoPa00' })
    expect(index.byGsis('00-0039999')).toEqual({ name: 'Rookie Player', espnId: '4999999', pfrId: undefined })
    expect(index.byGsis('00-0038888').espnId).toBeUndefined()
    expect(index.byPfr('NA')).toBeUndefined()
  })
})

describe('createAggregator pro Spieler', () => {
  const qb = { passer_id: '00-0033873', passer: 'P.Mahomes' }
  const plays = [
    // Mahomes: Pass auf Kelce (Fumble nach dem Catch: QB-EPA bleibt positiv), Pass auf Rice, Sack, Scramble
    play({ ...qb, pass: '1', epa: '-0.5', qb_epa: '0.9', cpoe: '10', receiver_id: '00-0030506', receiver: 'T.Kelce', air_yards: '8', yards_after_catch: '6' }),
    play({ ...qb, pass: '1', epa: '-0.7', qb_epa: '-0.7', cpoe: '-30', receiver_id: '00-0039999', receiver: 'R.Rookie', air_yards: '20' }),
    play({ ...qb, pass: '1', epa: '-1.2', qb_epa: '-1.2', sack: '1' }),
    play({ ...qb, play_type: 'run', pass: '1', epa: '0.4', qb_epa: '0.4', yards_gained: '9' }),
    // Lauf über 12 Yards und ein kurzer Lauf
    play({ play_type: 'run', rush: '1', epa: '0.6', yards_gained: '12', rusher_id: '00-0038000', rusher: 'I.Pacheco' }),
    play({ play_type: 'run', rush: '1', epa: '-0.2', yards_gained: '1', rusher_id: '00-0038000', rusher: 'I.Pacheco' }),
    // Aufgehobener Pass, 2-Point-Versuch und Kneel zählen nicht
    play({ ...qb, play_type: 'no_play', pass: '1', epa: '0.5', qb_epa: '0.5', receiver_id: '00-0030506' }),
    play({ ...qb, pass: '1', two_point_attempt: '1', epa: '1', qb_epa: '1', receiver_id: '00-0030506' }),
    play({ play_type: 'qb_kneel', rush: '1', epa: '-0.3', rusher_id: '00-0033873' }),
    // LV: ein Pass ohne Roster-Eintrag
    play({ posteam: 'LV', defteam: 'KC', pass: '1', epa: '0.2', qb_epa: '0.2', passer_id: '00-0037777', passer: 'G.Smith' }),
  ]
  const roster = rosterIndex([
    { gsis_id: '00-0033873', espn_id: '3139477', pfr_id: 'MahoPa00', full_name: 'Patrick Mahomes' },
    { gsis_id: '00-0030506', espn_id: '15847', pfr_id: 'KelcTr00', full_name: 'Travis Kelce' },
    { gsis_id: '00-0038000', espn_id: '4361529', pfr_id: 'PachIs00', full_name: 'Isiah Pacheco' },
    { gsis_id: '00-0039999', espn_id: 'NA', pfr_id: 'RookRo00', full_name: 'Rookie Receiver' },
    { gsis_id: '00-0041111', espn_id: '3051909', pfr_id: 'CrosMa00', full_name: 'Maxx Crosby' },
  ])
  const pfr = pressureIndex([{ pfr_player_id: 'MahoPa00', times_pressured: '2', times_sacked: '1' }])
  const ngs = ngsIndex([{ player_gsis_id: '00-0033873', week: '1', avg_time_to_throw: '2.75', attempts: '30' }])
  const passRush = passRushIndex([
    { pfr_player_id: 'WilsTy00', pfr_player_name: 'Tyree Wilson', def_pressures: '1', def_times_hurried: '1' },
    { pfr_player_id: 'CrosMa00', pfr_player_name: 'Maxx Crosby', def_pressures: '2', def_sacks: '1', def_times_hurried: '1' },
  ])

  function players(sources) {
    const aggregator = createAggregator(resolve, sources)
    for (const p of plays) aggregator.add(p)
    return aggregator.playerResult({ season: 2026, generatedAt: 'jetzt', sourceUpdatedAt: 'gestern' })
  }
  const data = players({ roster, pfr, ngs, passRush })
  const game = data['2-13-12']

  it('legt eine Datei pro Spiel unter dem Spielschlüssel an', () => {
    expect(Object.keys(data)).toEqual(['2-13-12'])
    expect(game).toMatchObject({ version: 1, season: 2026, generatedAt: 'jetzt', sourceUpdatedAt: 'gestern', id: '2026_01_LV_KC', week: 1 })
    expect(game.home.team).toBe('12')
    expect(game.away.team).toBe('13')
  })

  it('zählt beim Passing Dropbacks mit QB-EPA, dazu Pressure-Quote und Time to Throw', () => {
    expect(game.home.passing).toEqual([
      {
        id: '3139477',
        name: 'Patrick Mahomes',
        dropbacks: 4,
        epa: -0.15,
        epaTotal: -0.6,
        sr: 0.5,
        cpoe: -0.1,
        pressureRate: 0.5,
        timeToThrow: 2.75,
      },
    ])
  })

  it('zählt Läufe ohne Scrambles und Kneels', () => {
    expect(game.home.rushing).toEqual([{ id: '4361529', name: 'Isiah Pacheco', rushes: 2, epa: 0.2, epaTotal: 0.4, sr: 0.5, long: 1 }])
  })

  it('zählt Targets mit EPA, Anteil, aDOT und Yards nach dem Catch', () => {
    expect(game.home.receiving).toEqual([
      // gleich viele Targets: mehr EPA zuerst
      { id: '15847', name: 'Travis Kelce', targets: 1, share: 0.5, adot: 8, yac: 6, epa: -0.5, epaTotal: -0.5, sr: 0 },
      { id: null, name: 'Rookie Receiver', targets: 1, share: 0.5, adot: 20, yac: 0, epa: -0.7, epaTotal: -0.7, sr: 0 },
    ])
  })

  it('übernimmt die Pass-Rusher der Defense, die meisten Pressures zuerst', () => {
    expect(game.away.passRush).toEqual([
      { id: '3051909', name: 'Maxx Crosby', pressures: 2, sacks: 1, hurries: 1, hits: 0 },
      { id: null, name: 'Tyree Wilson', pressures: 1, sacks: 0, hurries: 1, hits: 0 },
    ])
    expect(game.home.passRush).toEqual([])
  })

  it('kommt ohne Zusatzquellen aus: Kurznamen, keine IDs, keine Quellen-Werte', () => {
    const plain = players({})['2-13-12']
    expect(plain.home.passing[0]).toEqual({ id: null, name: 'P.Mahomes', dropbacks: 4, epa: -0.15, epaTotal: -0.6, sr: 0.5, cpoe: -0.1 })
    expect(plain.away.passing[0]).toMatchObject({ id: null, name: 'G.Smith', dropbacks: 1 })
    expect(plain.home).not.toHaveProperty('passRush')
  })

  it('setzt ohne PFR-Zeile des Quarterbacks die Pressure-Quote auf null', () => {
    expect(game.away.passing[0]).toMatchObject({ name: 'G.Smith', pressureRate: null, timeToThrow: null })
  })
})
