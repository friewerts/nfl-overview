import { describe, expect, it } from 'vitest'
import scoreboardRaw from './__fixtures__/scoreboard.json'
import standingsRaw from './__fixtures__/standings.json'
import summaryRaw from './__fixtures__/summary.json'
import leadersRaw from './__fixtures__/leaders.json'
import teamStatsRaw from './__fixtures__/teamstats.json'
import rosterRaw from './__fixtures__/roster.json'
import scheduleRaw from './__fixtures__/schedule.json'
import newsRaw from './__fixtures__/news.json'
import {
  normalizeGame,
  normalizeLeaders,
  normalizeNews,
  normalizeRoster,
  normalizeSchedule,
  normalizeScoreboard,
  normalizeStandings,
  normalizeSummary,
  normalizeTeamStats,
  toNumber,
  weekLabels,
} from './normalize'
import { liveInterval } from './queries'

describe('toNumber', () => {
  it('liest Zahlen aus Strings, Objekten und Tausendertrennern', () => {
    expect(toNumber('1,658')).toBe(1658)
    expect(toNumber({ value: 31, displayValue: '31' })).toBe(31)
    expect(toNumber(undefined, 7)).toBe(7)
    expect(toNumber('abc', 0)).toBe(0)
  })
})

describe('normalizeScoreboard', () => {
  const sb = normalizeScoreboard(scoreboardRaw)

  it('liest Saison, Woche und Kalender', () => {
    expect(sb.season).toBe(2026)
    expect(sb.seasonType).toBe(2)
    expect(sb.week).toBe(13)
    const regular = sb.calendar.filter((w) => w.seasonType === 2)
    expect(regular).toHaveLength(18)
    expect(regular[0]).toMatchObject({ week: 1, label: 'Woche 1', shortLabel: '1' })
    const post = sb.calendar.filter((w) => w.seasonType === 3).map((w) => w.shortLabel)
    expect(post).toEqual(['WC', 'DIV', 'CONF', 'SB'])
    expect(sb.calendar.find((w) => w.seasonType === 1)?.shortLabel).toBe('HOF')
  })

  it('normalisiert ein beendetes Spiel', () => {
    const game = sb.games.find((g) => g.id === '401873096')!
    expect(game.state).toBe('post')
    expect(game.away.team.abbr).toBe('KC')
    expect(game.home.team.abbr).toBe('LAR')
    expect(game.away.score).toBe(17)
    expect(game.home.score).toBe(10)
    expect(game.away.winner).toBe(true)
    expect(game.home.linescores).toEqual([0, 7, 3, 0])
    expect(game.broadcasts).toContain('Prime Video')
    expect(game.leaders[0]).toMatchObject({ category: 'passingYards', name: 'Patrick Mahomes' })
    // Logos/Farben kommen aus den statischen Stammdaten
    expect(game.away.team.color).toBe('#e31837')
  })

  it('normalisiert ein angesetztes Spiel mit Quote und Wetter', () => {
    const game = sb.games.find((g) => g.state === 'pre')!
    expect(game.home.score).toBeNull()
    expect(game.odds?.details).toMatch(/[A-Z]+ -?\d/)
    expect(game.weather?.text).toBeTruthy()
    expect(game.status.name).toBe('STATUS_SCHEDULED')
  })

  it('kennt die spielfreien Teams', () => {
    expect(sb.byeTeams.map((t) => t.abbr).sort()).toEqual(['BAL', 'IND', 'LV', 'NYJ'])
  })

  it('sortiert Spiele chronologisch', () => {
    const dates = sb.games.map((g) => g.date)
    expect([...dates].sort()).toEqual(dates)
  })
})

describe('normalizeGame (live)', () => {
  it('liest die Live-Situation inkl. Ballbesitz und Timeouts', () => {
    const event = structuredClone(scoreboardRaw.events[2]) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    const comp = event.competitions[0]
    comp.status = {
      clock: 233,
      displayClock: '3:53',
      period: 3,
      type: { name: 'STATUS_IN_PROGRESS', state: 'in', completed: false, detail: '3:53 - 3rd Quarter', shortDetail: '3:53 - 3rd' },
    }
    comp.competitors[0].score = '14'
    comp.competitors[1].score = '10'
    comp.situation = {
      down: 2,
      distance: 7,
      downDistanceText: '2nd & 7 at NE 18',
      shortDownDistanceText: '2nd & 7',
      possessionText: 'NE 18',
      isRedZone: true,
      homeTimeouts: 2,
      awayTimeouts: 3,
      possession: '16',
      lastPlay: { text: 'J. McCarthy pass short right to J. Jefferson for 12 yards', probability: { homeWinPercentage: 0.41 } },
    }
    const game = normalizeGame(event)
    expect(game.state).toBe('in')
    expect(game.status).toMatchObject({ period: 3, clock: '3:53' })
    expect(game.situation).toMatchObject({
      possessionTeamId: '16',
      shortDownDistance: '2nd & 7',
      isRedZone: true,
      homeWinPct: 0.41,
    })
    expect(game.home.timeouts).toBe(2)
    expect(game.away.timeouts).toBe(3)
    expect(game.home.score).toBe(14)
  })
})

describe('weekLabels', () => {
  it('übersetzt Pre- und Postseason-Bezeichnungen', () => {
    expect(weekLabels(1, 3, 'Preseason Week 2')).toEqual({ label: 'Preseason · Woche 2', shortLabel: 'P2' })
    expect(weekLabels(3, 4, 'Super Bowl')).toEqual({ label: 'Super Bowl', shortLabel: 'SB' })
    expect(weekLabels(3, 1)).toEqual({ label: 'Wild Card Round', shortLabel: 'WC' })
    expect(weekLabels(2, 14)).toEqual({ label: 'Woche 14', shortLabel: '14' })
  })
})

describe('normalizeStandings', () => {
  const st = normalizeStandings(standingsRaw)

  it('gliedert in 2 Conferences mit je 4 Divisionen', () => {
    expect(st.season).toBe(2026)
    expect(st.conferences.map((c) => c.abbr)).toEqual(['AFC', 'NFC'])
    for (const conf of st.conferences) {
      expect(conf.divisions.map((d) => d.shortName)).toEqual(['East', 'North', 'South', 'West'])
      expect(conf.bySeed).toHaveLength(16)
    }
    expect(Object.keys(st.byTeamId)).toHaveLength(32)
  })

  it('sortiert Divisionen nach Seed und vergibt Divisionsplätze', () => {
    const afcEast = st.conferences[0]!.divisions[0]!
    expect(afcEast.entries.map((e) => e.team.abbr)).toEqual(['BUF', 'NE', 'NYJ', 'MIA'])
    expect(afcEast.entries.map((e) => e.divisionRank)).toEqual([1, 2, 3, 4])
  })

  it('liest Bilanzen, Clincher und Seeds', () => {
    const mia = Object.values(st.byTeamId).find((e) => e.team.abbr === 'MIA')!
    expect(mia.record).toBe('1-11')
    expect(mia.clincher).toEqual({ code: 'e', description: 'Eliminated from Playoff Contention' })
    expect(mia.seed).toBe(16)
    const nyg = Object.values(st.byTeamId).find((e) => e.team.abbr === 'NYG')!
    expect(nyg.record).toBe('7-4-1')
    expect(nyg.home).toMatch(/^\d+-\d+/)
    const afcSeeds = st.conferences[0]!.bySeed.map((e) => e.seed)
    expect(afcSeeds).toEqual([...Array(16).keys()].map((i) => i + 1))
  })
})

describe('normalizeSummary', () => {
  const sum = normalizeSummary(summaryRaw)

  it('liefert Spielkopf und Linescore', () => {
    expect(sum.game.state).toBe('post')
    expect(sum.game.away.team.abbr).toBe('KC')
    expect(sum.game.away.score).toBe(17)
    expect(sum.game.home.linescores).toEqual([0, 7, 3, 0])
    expect(sum.game.venue?.name).toBe('SoFi Stadium')
    expect(sum.attendance).toBe(72662)
  })

  it('paart Team-Statistiken Gast/Heim ohne Duplikate', () => {
    const names = sum.teamStats.map((r) => r.name)
    expect(new Set(names).size).toBe(names.length)
    const yards = sum.teamStats.find((r) => r.name === 'totalYards')!
    expect(yards.away).toBe('399')
    expect(yards.label).toBe('Total Yards')
  })

  it('liest Spielerstatistiken über die Labels', () => {
    const kc = sum.playerStats.find((p) => p.teamId === '12')!
    const passing = kc.categories.find((c) => c.name === 'passing')!
    expect(passing.columns[0]).toBe('C/ATT')
    expect(passing.athletes[0]!.stats).toHaveLength(passing.columns.length)
    // Leere Kategorien (z. B. Fumbles) werden ausgelassen
    expect(kc.categories.every((c) => c.athletes.length > 0)).toBe(true)
  })

  it('liest Scoring Plays, Drives und Siegwahrscheinlichkeit', () => {
    expect(sum.scoringPlays).toHaveLength(6)
    expect(sum.scoringPlays[0]).toMatchObject({ type: 'FG', period: 2, awayScore: 3, homeScore: 0 })
    expect(sum.drives.length).toBeGreaterThan(5)
    expect(sum.winProbability.length).toBeGreaterThan(10)
    expect(sum.winProbability[0]!.homeWinPct).toBeGreaterThan(0)
    expect(sum.leaders).toHaveLength(2)
  })
})

describe('normalizeLeaders / normalizeTeamStats', () => {
  it('liest Leader-Kategorien', () => {
    const l = normalizeLeaders(leadersRaw)
    expect(l.season).toBe(2026)
    expect(l.categories[0]).toMatchObject({ name: 'passingYards', label: 'Passing Yards' })
    expect(l.categories[0]!.leaders[0]).toMatchObject({ name: 'Joe Burrow', teamId: '4', value: 3542 })
  })

  it('liest Team-Statistiken (eigene und gegnerische)', () => {
    const ts = normalizeTeamStats(teamStatsRaw)
    const det = ts.teams.find((t) => t.teamId === '8')!
    expect(det.gamesPlayed).toBe(12)
    expect(det.own['passing.netYardsPerGame']?.value).toBeCloseTo(400.25)
    expect(det.opp['passing.sacks']?.value).toBe(41)
    expect(det.own['defensiveinterceptions.interceptions']?.value).toBe(9)
  })
})

describe('normalizeSchedule / normalizeRoster / normalizeNews', () => {
  it('liest den Spielplan aus Teamsicht', () => {
    const s = normalizeSchedule(scheduleRaw, '12')
    expect(s.games).toHaveLength(17)
    expect(s.byeWeek).toBe(5)
    expect(s.recordSummary).toBe('9-3')
    expect(s.games[0]).toMatchObject({ week: 1, isHome: true, teamScore: 31, opponentScore: 10, result: 'W' })
    expect(s.games[0]!.opponent.abbr).toBe('DEN')
    const upcoming = s.games.find((g) => g.state === 'pre')!
    expect(upcoming.teamScore).toBeNull()
    expect(upcoming.result).toBeUndefined()
  })

  it('liest den Kader gruppiert', () => {
    const r = normalizeRoster(rosterRaw, '12')
    expect(r.coach).toBe('Andy Reid')
    expect(r.groups.map((g) => g.key)).toContain('offense')
    expect(r.groups.find((g) => g.key === 'suspended')).toBeUndefined()
    expect(r.groups[0]!.players[0]).toMatchObject({ position: 'WR' })
  })

  it('liest News mit Bild und Link', () => {
    const n = normalizeNews(newsRaw)
    expect(n).toHaveLength(3)
    expect(n[0]!.headline).toBeTruthy()
    expect(n[0]!.url).toMatch(/^https:\/\/www\.espn\.com\//)
  })
})

describe('liveInterval', () => {
  const now = Date.parse('2026-12-13T17:50:00Z')
  it('pollt schnell bei laufenden Spielen', () => {
    expect(liveInterval([{ state: 'in', date: '2026-12-13T17:00:00Z' }], now)).toBe(15_000)
  })
  it('pollt mittel kurz vor Anstoß', () => {
    expect(liveInterval([{ state: 'pre', date: '2026-12-13T18:00:00Z' }], now)).toBe(30_000)
  })
  it('pollt langsam ohne anstehende Spiele', () => {
    expect(liveInterval([{ state: 'post', date: '2026-12-13T14:00:00Z' }, { state: 'pre', date: '2026-12-14T18:00:00Z' }], now)).toBe(300_000)
  })
})
