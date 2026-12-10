/**
 * Advanced Stats aus den Play-by-Play-Daten von nflverse (EPA-Modell von nflfastR):
 * EPA, Success Rate & Co. pro Team – für die Offense und die Defense (zugelassene
 * Werte), getrennt nach Regular Season und Playoffs. Dazu, jeweils über nflverse:
 * - Tendenzen aus dem FTN-Charting (FTN Data, CC BY-SA 4.0), über Spiel- und Play-ID
 *   mit den Play-by-Play-Daten verknüpft,
 * - Pressures aus den Advanced Stats von Pro Football Reference (pro QB und Spiel),
 * - Time to Throw aus den NFL Next Gen Stats (pro QB und Woche).
 *
 * Reine Funktionen ohne Netzwerk und Dateisystem. Das CLI steht in
 * scripts/update-advanced-stats.mjs, die Tests in advanced-stats.test.mjs.
 *
 * Definitionen (angelehnt an rbsdm.com bzw. den nflfastR-Standard):
 * - EPA-Plays: Dropbacks (Pässe, Sacks, Scrambles) und Läufe mit EPA-Wert, auch wenn
 *   eine Strafe das Play aufhebt. Kneels, Spikes und 2-Point-Versuche zählen nicht.
 * - Success: EPA > 0.
 * - Explosive Plays: Läufe (inkl. Scrambles) ab 10 Yards, Pässe ab 20 Yards – über die
 *   tatsächlich gelaufenen Spielzüge (ohne aufgehobene Plays).
 * - CPOE: Mittelwert über alle Passversuche mit CPOE-Wert.
 * - Red Zone: Drives mit mindestens einem Snap an oder innerhalb der gegnerischen
 *   20-Yard-Linie; TD-Quote = Anteil dieser Drives, die mit einem Touchdown enden.
 * - Sack-Quote: Sacks pro Passversuch inklusive Sacks (ohne Scrambles).
 * - PROE (nur Offense): Passquote minus erwartete Passquote (`xpass`) auf 1. und
 *   2. Down in neutralen Situationen – Siegchance 20–80 %, nicht in den letzten zwei
 *   Minuten einer Halbzeit.
 *
 * Tendenzen (FTN), jeweils über die EPA-Plays mit FTN-Charting:
 * - Play Action, Screens: Anteil der Dropbacks; Motion, No Huddle, RPO: Anteil aller
 *   Plays; Under Center: Anteil der Plays mit bekannter QB-Position (U/S/P).
 * - EPA mit bzw. ohne Play Action: EPA pro Dropback.
 * - Blitz (Defense): Dropbacks mit mindestens einem Blitzer, über Dropbacks mit
 *   plausiblem Pass-Rush (1–11 Rusher, davon höchstens alle Blitzer – die Daten
 *   enthalten Tippfehler wie 56). Dazu EPA beim Blitz bzw. ohne und die Pass-Rusher
 *   im Schnitt.
 * - Box 8+ (Defense): Anteil der Läufe gegen acht oder mehr Verteidiger in der Box.
 *
 * Pressure (PFR), nur über Team-Spiele mit PFR-Daten:
 * - Pressure-Quote: Pressures (gehetzt, getroffen oder gesackt) pro Dropback – gezählt
 *   werden die tatsächlich gelaufenen Dropbacks inkl. Sacks und Scrambles. Die Defense
 *   bekommt die Werte der gegnerischen Quarterbacks: Summiert man die Pressures der
 *   einzelnen Verteidiger, zählen Plays mit zwei Verteidigern doppelt.
 * - Sacks pro Pressure: Anteil der Pressures, die in einem Sack enden.
 *
 * Time to Throw (NGS, nur Offense): Sekunden vom Snap bis zum Wurf, gemittelt über die
 * Wochenwerte der Quarterbacks (NGS führt sie ab 15 Pässen) und nach Pässen gewichtet.
 *
 * Pro Spiel (für die Spielseite) gelten dieselben Definitionen, nur über die Plays eines
 * Spiels: je Team die Werte der Offense und die Blitz-Quote der Defense – alles andere
 * zur Defense steht schon bei der Offense des Gegners. PROE erst ab 10 neutralen Plays,
 * die Time to Throw aus der NGS-Woche des Spiels.
 *
 * Pro Spieler und Spiel zählen – wie im Boxscore – nur tatsächlich gelaufene Spielzüge
 * (ohne aufgehobene Plays und 2-Point-Versuche):
 * - Passing: Dropbacks (Pässe, Sacks, Scrambles) des Quarterbacks mit QB-EPA – anders als
 *   bei der EPA verliert der Quarterback nichts, wenn der Receiver nach dem Catch fumbelt.
 *   Pressure-Quote: Pressures laut PFR pro Dropback, Time to Throw aus der NGS-Woche.
 * - Laufspiel: Läufe ohne Scrambles (die zählen als Dropbacks) und ohne Kneels; dazu die
 *   Läufe ab 10 Yards.
 * - Passempfang: Targets (Passversuche auf den Spieler, ohne Sacks) mit EPA, Anteil an den
 *   Targets des Teams, Air Yards pro Target (aDOT) und Yards nach dem Catch.
 * - Pass Rush: Pressures, Sacks, Hurries und QB-Hits je Verteidiger laut PFR.
 * Namen und ESPN-IDs kommen aus den nflverse-Rostern (GSIS- bzw. PFR-ID → ESPN-ID).
 */

/** Version des JSON-Formats – die App liest nur diese */
export const FORMAT_VERSION = 1

/** Version des JSON-Formats der Werte pro Spiel */
export const GAME_FORMAT_VERSION = 1

/** Version des JSON-Formats der Spielerwerte (eine Datei pro Spiel) */
export const PLAYER_FORMAT_VERSION = 1

/** nflverse `season_type` → Saisonteil wie bei ESPN (2 = Regular Season, 3 = Playoffs) */
const SEASON_TYPES = { REG: '2', POST: '3' }

/** nflverse-Kürzel, die von ESPN abweichen */
const ABBR_ALIASES = { LA: 'LAR', WAS: 'WSH' }

/** Spalten der Play-by-Play-CSV, die die Auswertung liest */
export const COLUMNS = [
  'game_id',
  'play_id',
  'season',
  'season_type',
  'week',
  'home_team',
  'away_team',
  'posteam',
  'defteam',
  'play_type',
  'pass',
  'rush',
  'two_point_attempt',
  'epa',
  'yards_gained',
  'sack',
  'cpoe',
  'xpass',
  'wp',
  'down',
  'half_seconds_remaining',
  'yardline_100',
  'fixed_drive',
  'fixed_drive_result',
  'qb_epa',
  'air_yards',
  'yards_after_catch',
  // Dropback-Spieler inkl. Scrambles; Läufer ohne Scrambles; Passempfänger
  'passer_id',
  'passer',
  'rusher_id',
  'rusher',
  'receiver_id',
  'receiver',
]

/**
 * Die Saison, deren Daten gerade interessieren: ab September die laufende, davor
 * (Playoffs im Januar/Februar und die Offseason) die vorherige.
 */
export function currentSeason(now = new Date()) {
  const year = now.getUTCFullYear()
  return now.getUTCMonth() >= 8 ? year : year - 1
}

/** nflverse-Kürzel → ESPN-Team-ID (aus src/data/teams.json) */
export function createTeamResolver(teams) {
  const idByAbbr = new Map(teams.map((t) => [t.abbr, t.id]))
  return (abbr) => idByAbbr.get(ABBR_ALIASES[abbr] ?? abbr)
}

/* ------------------------------------------------------------------ */
/* CSV                                                                  */
/* ------------------------------------------------------------------ */

const QUOTE = 34
const COMMA = 44
const LF = 10
const CR = 13

const FIELD_START = 0
const UNQUOTED = 1
const QUOTED = 2
const QUOTE_IN_QUOTED = 3

/**
 * Streaming-CSV-Parser nach RFC 4180: Felder in Anführungszeichen dürfen Kommas,
 * Zeilenumbrüche und verdoppelte Anführungszeichen enthalten. `push` nimmt beliebig
 * geschnittene Textstücke an; `onRecord` bekommt jede vollständige Zeile als Array.
 */
export function createCsvParser(onRecord) {
  let state = FIELD_START
  let field = ''
  let record = []
  let skipLf = false

  const endField = (value) => {
    record.push(value)
    field = ''
  }
  const endRecord = () => {
    onRecord(record)
    record = []
  }

  return {
    push(chunk) {
      let start = 0
      for (let i = 0; i < chunk.length; i++) {
        const c = chunk.charCodeAt(i)
        if (skipLf) {
          skipLf = false
          if (c === LF) continue
        }
        switch (state) {
          case FIELD_START:
            if (c === QUOTE) {
              state = QUOTED
              start = i + 1
            } else if (c === COMMA) {
              endField('')
            } else if (c === LF || c === CR) {
              // Leerzeilen überspringen; nach einem Komma endet die Zeile mit einem leeren Feld
              if (record.length > 0) {
                endField('')
                endRecord()
              }
              skipLf = c === CR
            } else {
              state = UNQUOTED
              start = i
            }
            break
          case UNQUOTED:
            if (c === COMMA || c === LF || c === CR) {
              endField(field + chunk.slice(start, i))
              if (c !== COMMA) {
                endRecord()
                skipLf = c === CR
              }
              state = FIELD_START
            }
            break
          case QUOTED:
            if (c === QUOTE) {
              field += chunk.slice(start, i)
              state = QUOTE_IN_QUOTED
            }
            break
          case QUOTE_IN_QUOTED:
            if (c === QUOTE) {
              // verdoppeltes Anführungszeichen
              field += '"'
              state = QUOTED
              start = i + 1
            } else if (c === COMMA || c === LF || c === CR) {
              endField(field)
              if (c !== COMMA) {
                endRecord()
                skipLf = c === CR
              }
              state = FIELD_START
            } else {
              // nicht RFC-konform ("ab"c) – das Zeichen als Text übernehmen
              field += chunk[i]
              state = UNQUOTED
              start = i + 1
            }
            break
        }
      }
      if (state === UNQUOTED || state === QUOTED) field += chunk.slice(start)
    },
    end() {
      if (state !== FIELD_START || record.length > 0) endField(field)
      if (record.length > 0) endRecord()
      state = FIELD_START
      skipLf = false
    },
  }
}

/**
 * CSV mit Kopfzeile: ruft `onRow` für jede Zeile mit einem Objekt aus den gewünschten
 * Spalten auf. Fehlt eine Spalte, wirft `push` einen Fehler – lieber gar keine Werte
 * als falsche.
 */
function createColumnParser(columns, label, onRow) {
  let indices
  return createCsvParser((record) => {
    if (!indices) {
      const position = new Map(record.map((name, i) => [name, i]))
      const missing = columns.filter((name) => !position.has(name))
      if (missing.length > 0) throw new Error(`Spalten fehlen in der ${label}: ${missing.join(', ')}`)
      indices = columns.map((name) => position.get(name))
      return
    }
    const row = {}
    for (let i = 0; i < columns.length; i++) row[columns[i]] = record[indices[i]] ?? ''
    onRow(row)
  })
}

/** Liest Play-by-Play-CSV und ruft `onPlay` mit den Spalten von {@link COLUMNS} auf. */
export function createPlayParser(onPlay) {
  return createColumnParser(COLUMNS, 'Play-by-Play-CSV', onPlay)
}

/* ------------------------------------------------------------------ */
/* FTN-Charting                                                         */
/* ------------------------------------------------------------------ */

/** Spalten der FTN-Charting-CSV, die die Auswertung liest */
export const FTN_COLUMNS = [
  'nflverse_game_id',
  'nflverse_play_id',
  'qb_location',
  'n_defense_box',
  'is_no_huddle',
  'is_motion',
  'is_play_action',
  'is_screen_pass',
  'is_rpo',
  'n_blitzers',
  'n_pass_rushers',
]

const QB_LOCATIONS = new Set(['U', 'S', 'P'])

/** Schlüssel eines Plays – Play-IDs kommen mal als "40", mal als "40.0" */
export function playKey(gameId, playId) {
  return `${gameId}|${Number(playId)}`
}

/** Anzahl Spieler: nur 1–11 ist plausibel */
function players(value) {
  const n = num(value)
  return n !== undefined && Number.isInteger(n) && n >= 1 && n <= 11 ? n : undefined
}

/**
 * Liest FTN-Charting-CSV in einen Index Spiel+Play → kompakte Charting-Werte, der
 * später beim Durchlauf der Play-by-Play-Daten nachgeschlagen wird.
 */
export function createFtnIndex() {
  const charts = new Map()
  const parser = createColumnParser(FTN_COLUMNS, 'FTN-Charting-CSV', (row) => {
    if (!row.nflverse_game_id || num(row.nflverse_play_id) === undefined) return
    const rushers = players(row.n_pass_rushers)
    const blitzers = num(row.n_blitzers) ?? 0
    const rushKnown = rushers !== undefined && Number.isInteger(blitzers) && blitzers >= 0 && blitzers <= rushers
    charts.set(playKey(row.nflverse_game_id, row.nflverse_play_id), {
      qb: QB_LOCATIONS.has(row.qb_location) ? row.qb_location : undefined,
      box: players(row.n_defense_box),
      noHuddle: row.is_no_huddle === 'TRUE',
      motion: row.is_motion === 'TRUE',
      playAction: row.is_play_action === 'TRUE',
      screen: row.is_screen_pass === 'TRUE',
      rpo: row.is_rpo === 'TRUE',
      rushers: rushKnown ? rushers : undefined,
      blitz: rushKnown && blitzers > 0,
    })
  })
  return {
    push: (chunk) => parser.push(chunk),
    end: () => parser.end(),
    get: (gameId, playId) => charts.get(playKey(gameId, playId)),
    get size() {
      return charts.size
    },
  }
}

/* ------------------------------------------------------------------ */
/* Pressure (Pro Football Reference) und Time to Throw (Next Gen Stats)  */
/* ------------------------------------------------------------------ */

/** Spalten der PFR-Advanced-Stats zum Passspiel (pro QB und Spiel), die die Auswertung liest */
export const PFR_COLUMNS = ['game_id', 'team', 'pfr_player_id', 'times_pressured', 'times_sacked']

/** Anzahl: nur ganze Zahlen ab 0 */
function count(value) {
  const n = num(value)
  return n !== undefined && Number.isInteger(n) && n >= 0 ? n : undefined
}

/**
 * Liest die PFR-Advanced-Stats (pro QB und Spiel) in einen Index Spiel+Team → Pressures
 * und Sacks aller Quarterbacks des Teams, dazu je Quarterback. Ist ein Wert unplausibel,
 * zählt das ganze Team-Spiel nicht – lieber keine Quote als eine zu niedrige.
 */
export function createPressureIndex() {
  const teamGames = new Map()
  const quarterbacks = new Map()
  const parser = createColumnParser(PFR_COLUMNS, 'PFR-CSV', (row) => {
    if (!row.game_id || !row.team) return
    const key = `${row.game_id}|${row.team}`
    let entry = teamGames.get(key)
    if (!entry) {
      entry = { pressured: 0, sacked: 0, valid: true }
      teamGames.set(key, entry)
    }
    const pressured = count(row.times_pressured)
    const sacked = count(row.times_sacked)
    // Sacks sind Teil der Pressures
    if (pressured === undefined || sacked === undefined || sacked > pressured) {
      entry.valid = false
      return
    }
    entry.pressured += pressured
    entry.sacked += sacked
    if (row.pfr_player_id) quarterbacks.set(`${row.game_id}|${row.pfr_player_id}`, { pressured, sacked })
  })
  return {
    push: (chunk) => parser.push(chunk),
    end: () => parser.end(),
    /** Pressures eines Teams (nflverse-Kürzel wie in den Play-by-Play-Daten) in einem Spiel */
    get(gameId, team) {
      const entry = teamGames.get(`${gameId}|${team}`)
      return entry?.valid ? entry : undefined
    },
    /** Pressures eines Quarterbacks (PFR-ID) in einem Spiel */
    quarterback(gameId, pfrId) {
      return quarterbacks.get(`${gameId}|${pfrId}`)
    },
    get size() {
      return teamGames.size
    },
  }
}

/** Spalten der Next Gen Stats zum Passspiel (pro QB und Woche), die die Auswertung liest */
export const NGS_COLUMNS = ['season', 'season_type', 'week', 'team_abbr', 'player_gsis_id', 'avg_time_to_throw', 'attempts']

/** Woche des Super Bowls im Play-by-Play (seit 2021) – NGS zählt die Pro-Bowl-Woche mit und führt ihn eine Woche später */
const SUPER_BOWL_WEEK = 22

/** Gewichtete Summe der Time to Throw für einen Schlüssel */
function addTimeToThrow(map, key, seconds, attempts) {
  let entry = map.get(key)
  if (!entry) {
    entry = { seconds: 0, attempts: 0 }
    map.set(key, entry)
  }
  entry.seconds += seconds * attempts
  entry.attempts += attempts
}

/** NGS-Wochen, die zu einer Woche des Play-by-Play passen können */
function ngsWeeks(seasonType, week) {
  return seasonType === '3' && week === SUPER_BOWL_WEEK ? [week + 1, week] : [week]
}

/**
 * Liest die Next Gen Stats (alle Saisons, pro QB und Woche) und sammelt die Time to Throw
 * einer Saison je Saisonteil und Team sowie je Woche (= Spiel), gewichtet nach
 * Passversuchen, dazu je Quarterback und Woche. Woche 0 enthält die Saisonwerte und
 * zählt nicht.
 */
export function createNgsIndex(resolveTeam, season) {
  const teams = new Map()
  const weeks = new Map()
  const quarterbacks = new Map()
  const unknownTeams = new Set()
  const parser = createColumnParser(NGS_COLUMNS, 'Next-Gen-Stats-CSV', (row) => {
    if (num(row.season) !== season) return
    const seasonType = SEASON_TYPES[row.season_type]
    const week = num(row.week)
    const seconds = num(row.avg_time_to_throw)
    const attempts = count(row.attempts)
    if (!seasonType || !week || seconds === undefined || seconds <= 0 || seconds > 10 || !attempts) return
    const teamId = resolveTeam(row.team_abbr)
    if (!teamId) {
      unknownTeams.add(row.team_abbr)
      return
    }
    addTimeToThrow(teams, `${seasonType}|${teamId}`, seconds, attempts)
    addTimeToThrow(weeks, `${seasonType}|${week}|${teamId}`, seconds, attempts)
    if (row.player_gsis_id) addTimeToThrow(quarterbacks, `${seasonType}|${week}|${row.player_gsis_id}`, seconds, attempts)
  })
  const lookup = (map, seasonType, week, id) => {
    for (const candidate of ngsWeeks(seasonType, week)) {
      const entry = map.get(`${seasonType}|${candidate}|${id}`)
      if (entry) return entry.seconds / entry.attempts
    }
    return undefined
  }
  return {
    push: (chunk) => parser.push(chunk),
    end: () => parser.end(),
    /** Time to Throw eines Teams (ESPN-ID) im Saisonteil ("2" oder "3") */
    timeToThrow(seasonType, teamId) {
      const entry = teams.get(`${seasonType}|${teamId}`)
      return entry ? entry.seconds / entry.attempts : undefined
    },
    /** Time to Throw eines Teams in einer Woche des Play-by-Play, also in einem Spiel */
    timeToThrowInWeek(seasonType, week, teamId) {
      return lookup(weeks, seasonType, week, teamId)
    },
    /** Time to Throw eines Quarterbacks (GSIS-ID) in einer Woche des Play-by-Play */
    playerTimeToThrow(seasonType, week, gsisId) {
      return lookup(quarterbacks, seasonType, week, gsisId)
    },
    /** NGS-Kürzel ohne ESPN-Gegenstück (sollte leer bleiben) */
    unknownTeams,
    get size() {
      return teams.size
    },
  }
}

/** Spalten der PFR-Advanced-Stats zur Defense (pro Verteidiger und Spiel), die die Auswertung liest */
export const PFR_DEF_COLUMNS = [
  'game_id',
  'team',
  'pfr_player_id',
  'pfr_player_name',
  'def_pressures',
  'def_sacks',
  'def_times_hurried',
  'def_times_hitqb',
]

/**
 * Liest die PFR-Advanced-Stats zur Defense in einen Index Spiel+Team → Pass-Rusher mit
 * Pressures, Sacks (auch halbe), Hurries und QB-Hits. Verteidiger ohne Pass-Rush-Werte
 * und unplausible Zeilen fallen weg.
 */
export function createPassRushIndex() {
  const teamGames = new Map()
  const parser = createColumnParser(PFR_DEF_COLUMNS, 'PFR-Defense-CSV', (row) => {
    if (!row.game_id || !row.team || !row.pfr_player_id) return
    const pressures = count(row.def_pressures)
    const hurries = count(row.def_times_hurried)
    const hits = count(row.def_times_hitqb)
    const sacks = num(row.def_sacks)
    if (pressures === undefined || hurries === undefined || hits === undefined) return
    if (sacks === undefined || sacks < 0 || sacks > 11 || !Number.isInteger(sacks * 2)) return
    if (pressures + sacks + hurries + hits === 0) return
    const key = `${row.game_id}|${row.team}`
    let rushers = teamGames.get(key)
    if (!rushers) {
      rushers = []
      teamGames.set(key, rushers)
    }
    rushers.push({ pfrId: row.pfr_player_id, name: row.pfr_player_name, pressures, sacks, hurries, hits })
  })
  return {
    push: (chunk) => parser.push(chunk),
    end: () => parser.end(),
    /** Pass-Rusher eines Teams (nflverse-Kürzel) in einem Spiel */
    get(gameId, team) {
      return teamGames.get(`${gameId}|${team}`)
    },
    get size() {
      return teamGames.size
    },
  }
}

/* ------------------------------------------------------------------ */
/* Roster: Namen und ESPN-IDs der Spieler                               */
/* ------------------------------------------------------------------ */

/** Spalten der nflverse-Roster, die die Auswertung liest */
export const ROSTER_COLUMNS = ['gsis_id', 'espn_id', 'pfr_id', 'full_name']

/** ESPN-ID als Text ("4241479"), manche Dateien schreiben sie als Kommazahl */
function espnId(value) {
  const n = num(value)
  return n !== undefined && Number.isInteger(n) && n > 0 ? String(n) : undefined
}

/**
 * Liest die nflverse-Roster einer Saison in einen Index GSIS-ID bzw. PFR-ID → Name,
 * ESPN-ID (für den Link zur Spielerseite) und PFR-ID.
 */
export function createRosterIndex() {
  const byGsis = new Map()
  const byPfr = new Map()
  const parser = createColumnParser(ROSTER_COLUMNS, 'Roster-CSV', (row) => {
    const player = {
      name: row.full_name && row.full_name !== 'NA' ? row.full_name : undefined,
      espnId: espnId(row.espn_id),
      pfrId: row.pfr_id && row.pfr_id !== 'NA' ? row.pfr_id : undefined,
    }
    if (row.gsis_id && row.gsis_id !== 'NA') byGsis.set(row.gsis_id, player)
    if (player.pfrId) byPfr.set(player.pfrId, player)
  })
  return {
    push: (chunk) => parser.push(chunk),
    end: () => parser.end(),
    byGsis: (id) => byGsis.get(id),
    byPfr: (id) => byPfr.get(id),
    get size() {
      return byGsis.size
    },
  }
}

/* ------------------------------------------------------------------ */
/* Aggregation                                                          */
/* ------------------------------------------------------------------ */

function num(value) {
  if (value === undefined || value === '' || value === 'NA') return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function createSide() {
  return {
    plays: 0,
    epa: 0,
    successes: 0,
    dropbacks: 0,
    dropbackEpa: 0,
    dropbackSuccesses: 0,
    rushes: 0,
    rushEpa: 0,
    rushSuccesses: 0,
    snaps: 0,
    explosives: 0,
    passPlays: 0,
    sacks: 0,
    cpoeSum: 0,
    cpoeCount: 0,
    redZoneDrives: new Set(),
    redZoneTouchdowns: new Set(),
    neutralPlays: 0,
    neutralDropbacks: 0,
    neutralXpass: 0,
    // FTN-Charting
    charted: 0,
    chartedDropbacks: 0,
    motion: 0,
    noHuddle: 0,
    rpo: 0,
    qbKnown: 0,
    underCenter: 0,
    screens: 0,
    paDropbacks: 0,
    paEpa: 0,
    noPaEpa: 0,
    rushCharted: 0,
    rushersSum: 0,
    blitzes: 0,
    blitzEpa: 0,
    noBlitzEpa: 0,
    boxKnown: 0,
    stackedBoxes: 0,
    // Pressure (PFR)
    pressureDropbacks: 0,
    pressured: 0,
    pressureSacks: 0,
  }
}

const SCRIMMAGE_PLAY_TYPES = new Set(['pass', 'run', 'field_goal', 'qb_kneel', 'qb_spike'])

/** Zählt das FTN-Charting eines EPA-Plays für eine Seite. */
function addChart(side, chart, epa, isDropback) {
  side.charted++
  if (chart.motion) side.motion++
  if (chart.noHuddle) side.noHuddle++
  if (chart.rpo) side.rpo++
  if (chart.qb) {
    side.qbKnown++
    if (chart.qb === 'U') side.underCenter++
  }
  if (isDropback) {
    side.chartedDropbacks++
    if (chart.screen) side.screens++
    if (chart.playAction) {
      side.paDropbacks++
      side.paEpa += epa
    } else {
      side.noPaEpa += epa
    }
    if (chart.rushers !== undefined) {
      side.rushCharted++
      side.rushersSum += chart.rushers
      if (chart.blitz) {
        side.blitzes++
        side.blitzEpa += epa
      } else {
        side.noBlitzEpa += epa
      }
    }
  } else if (chart.box !== undefined) {
    side.boxKnown++
    if (chart.box >= 8) side.stackedBoxes++
  }
}

/**
 * Zählt ein Play für eine Seite (Offense des Ballbesitzers bzw. Defense des Gegners).
 * `chart`: FTN-Charting des Plays · `pressureCovered`: PFR hat Pressures zu dem Spiel.
 */
function addPlay(side, p, chart, pressureCovered) {
  if (p.two_point_attempt === '1') return
  const isDropback = p.pass === '1'
  const isRush = p.rush === '1' && !isDropback
  const epa = num(p.epa)

  // Tatsächlich gelaufene Dropbacks – so zählt auch PFR
  if (pressureCovered && isDropback && p.play_type !== 'no_play') side.pressureDropbacks++

  if ((isDropback || isRush) && epa !== undefined) {
    const success = epa > 0 ? 1 : 0
    side.plays++
    side.epa += epa
    side.successes += success
    if (isDropback) {
      side.dropbacks++
      side.dropbackEpa += epa
      side.dropbackSuccesses += success
    } else {
      side.rushes++
      side.rushEpa += epa
      side.rushSuccesses += success
    }
    if (chart) addChart(side, chart, epa, isDropback)

    const xpass = num(p.xpass)
    const wp = num(p.wp)
    const halfSeconds = num(p.half_seconds_remaining)
    if (
      xpass !== undefined &&
      wp !== undefined &&
      wp >= 0.2 &&
      wp <= 0.8 &&
      halfSeconds !== undefined &&
      halfSeconds > 120 &&
      (p.down === '1' || p.down === '2')
    ) {
      side.neutralPlays++
      side.neutralDropbacks += isDropback ? 1 : 0
      side.neutralXpass += xpass
    }
  }

  // Tatsächlich gelaufene Spielzüge (aufgehobene Plays haben den Typ "no_play")
  if (p.play_type === 'pass' || p.play_type === 'run') {
    const yards = num(p.yards_gained) ?? 0
    side.snaps++
    if (yards >= (p.play_type === 'run' ? 10 : 20)) side.explosives++
    if (p.play_type === 'pass') {
      side.passPlays++
      if (p.sack === '1') side.sacks++
    }
  }

  const cpoe = num(p.cpoe)
  if (cpoe !== undefined) {
    side.cpoeSum += cpoe
    side.cpoeCount++
  }

  const yardline = num(p.yardline_100)
  const isScrimmage = isDropback || p.rush === '1' || SCRIMMAGE_PLAY_TYPES.has(p.play_type)
  if (isScrimmage && yardline !== undefined && yardline <= 20 && p.fixed_drive) {
    const drive = `${p.game_id}:${p.fixed_drive}`
    side.redZoneDrives.add(drive)
    if (p.fixed_drive_result === 'Touchdown') side.redZoneTouchdowns.add(drive)
  }
}

function createPlayer(name) {
  return {
    name,
    dropbacks: 0,
    qbEpa: 0,
    qbSuccesses: 0,
    cpoeSum: 0,
    cpoeCount: 0,
    rushes: 0,
    rushEpa: 0,
    rushSuccesses: 0,
    longRuns: 0,
    targets: 0,
    targetEpa: 0,
    targetSuccesses: 0,
    airYards: 0,
    airYardsTargets: 0,
    yac: 0,
  }
}

/** Spieler eines Team-Spiels nach GSIS-ID; der Name aus dem Play-by-Play ist nur die Notlösung */
function playerOf(t, id, name) {
  let player = t.players.get(id)
  if (!player) {
    player = createPlayer(name)
    t.players.set(id, player)
  }
  return player
}

/** Zählt ein Play für die Spieler der Offense – nur tatsächlich gelaufene Spielzüge. */
function addPlayerPlay(t, p) {
  if (p.two_point_attempt === '1' || (p.play_type !== 'pass' && p.play_type !== 'run')) return
  if (p.pass === '1') {
    const epa = num(p.qb_epa)
    if (p.passer_id && epa !== undefined) {
      const passer = playerOf(t, p.passer_id, p.passer)
      passer.dropbacks++
      passer.qbEpa += epa
      if (epa > 0) passer.qbSuccesses++
      const cpoe = num(p.cpoe)
      if (cpoe !== undefined) {
        passer.cpoeSum += cpoe
        passer.cpoeCount++
      }
    }
  } else if (p.rush === '1' && p.rusher_id) {
    const epa = num(p.epa)
    if (epa !== undefined) {
      const rusher = playerOf(t, p.rusher_id, p.rusher)
      rusher.rushes++
      rusher.rushEpa += epa
      if (epa > 0) rusher.rushSuccesses++
      if ((num(p.yards_gained) ?? 0) >= 10) rusher.longRuns++
    }
  }
  if (p.play_type === 'pass' && p.sack !== '1' && p.receiver_id) {
    const epa = num(p.epa)
    if (epa === undefined) return
    const receiver = playerOf(t, p.receiver_id, p.receiver)
    t.targets++
    receiver.targets++
    receiver.targetEpa += epa
    if (epa > 0) receiver.targetSuccesses++
    const airYards = num(p.air_yards)
    if (airYards !== undefined) {
      receiver.airYards += airYards
      receiver.airYardsTargets++
    }
    receiver.yac += num(p.yards_after_catch) ?? 0
  }
}

function round(value, digits = 4) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function ratio(numerator, denominator) {
  return denominator > 0 ? round(numerator / denominator) : null
}

/** Kennzahlen einer Seite; fehlende Werte sind `null` (unbekannt ist nicht 0). */
function summarize(side, { offense, withFtn, withPfr }) {
  const stats = {
    plays: side.plays,
    epa: ratio(side.epa, side.plays),
    sr: ratio(side.successes, side.plays),
    dropbacks: side.dropbacks,
    passEpa: ratio(side.dropbackEpa, side.dropbacks),
    passSr: ratio(side.dropbackSuccesses, side.dropbacks),
    rushes: side.rushes,
    rushEpa: ratio(side.rushEpa, side.rushes),
    rushSr: ratio(side.rushSuccesses, side.rushes),
    explosive: ratio(side.explosives, side.snaps),
    // nflverse liefert CPOE in Prozentpunkten – gespeichert wird wie bei allen Quoten ein Anteil
    cpoe: ratio(side.cpoeSum / 100, side.cpoeCount),
    rzDrives: side.redZoneDrives.size,
    rzTd: ratio(side.redZoneTouchdowns.size, side.redZoneDrives.size),
    sackRate: ratio(side.sacks, side.passPlays),
  }
  if (offense) stats.proe = ratio(side.neutralDropbacks - side.neutralXpass, side.neutralPlays)
  if (withPfr) {
    stats.pressureRate = ratio(side.pressured, side.pressureDropbacks)
    stats.sacksPerPressure = ratio(side.pressureSacks, side.pressured)
  }
  if (!withFtn) return stats

  stats.charted = side.charted
  if (offense) {
    Object.assign(stats, {
      paRate: ratio(side.paDropbacks, side.chartedDropbacks),
      paEpa: ratio(side.paEpa, side.paDropbacks),
      noPaEpa: ratio(side.noPaEpa, side.chartedDropbacks - side.paDropbacks),
      motionRate: ratio(side.motion, side.charted),
      underCenterRate: ratio(side.underCenter, side.qbKnown),
      noHuddleRate: ratio(side.noHuddle, side.charted),
      screenRate: ratio(side.screens, side.chartedDropbacks),
      rpoRate: ratio(side.rpo, side.charted),
    })
  } else {
    Object.assign(stats, {
      blitzRate: ratio(side.blitzes, side.rushCharted),
      blitzEpa: ratio(side.blitzEpa, side.blitzes),
      noBlitzEpa: ratio(side.noBlitzEpa, side.rushCharted - side.blitzes),
      avgRushers: ratio(side.rushersSum, side.rushCharted),
      boxRate: ratio(side.stackedBoxes, side.boxKnown),
    })
  }
  return stats
}

/** Kennzahlen pro Spiel: die Offense eines Teams … */
const GAME_OFFENSE_KEYS = [
  'plays',
  'epa',
  'sr',
  'dropbacks',
  'passEpa',
  'rushes',
  'rushEpa',
  'explosive',
  'cpoe',
  'rzDrives',
  'rzTd',
  'proe',
  'pressureRate',
  'paRate',
  'motionRate',
]
/** … und von der Defense nur, was nicht schon bei der Offense des Gegners steht */
const GAME_DEFENSE_KEYS = ['blitzRate']
/** PROE eines Spiels erst ab so vielen neutralen Plays – sonst zu zufällig */
const MIN_GAME_NEUTRAL_PLAYS = 10

function pick(stats, keys) {
  const picked = {}
  for (const key of keys) if (key in stats) picked[key] = stats[key]
  return picked
}

/** Quellenangaben der Zusatzquellen – gleich in beiden Dateien */
function sourceInfo({ ftn, pfr, ngs, ftnUpdatedAt, pfrUpdatedAt, ngsUpdatedAt }) {
  return {
    ...(ftn && { ftn: { source: 'FTN Data via nflverse', license: 'CC BY-SA 4.0', updatedAt: ftnUpdatedAt ?? null } }),
    ...(pfr && { pfr: { source: 'Pro Football Reference via nflverse', updatedAt: pfrUpdatedAt ?? null } }),
    ...(ngs && { ngs: { source: 'NFL Next Gen Stats via nflverse', updatedAt: ngsUpdatedAt ?? null } }),
  }
}

/** Schlüssel eines Spiels: Saisonteil, Gast- und Heimteam – nur wenn beide Teams Plays haben */
function gameKey(game) {
  if (!game.awayId || !game.homeId || !game.teams.has(game.awayId) || !game.teams.has(game.homeId)) return undefined
  return `${game.seasonType}-${game.awayId}-${game.homeId}`
}

/** Mehr Volumen zuerst, dann mehr EPA, dann alphabetisch – stabil über alle Läufe */
function byVolume(volume) {
  return (a, b) => b[volume] - a[volume] || (b.epaTotal ?? 0) - (a.epaTotal ?? 0) || a.name.localeCompare(b.name)
}

/** Spielertabellen eines Team-Spiels (Offense plus Pass-Rusher der Defense) */
function playerTables(t, { gameId, game, pfr, ngs, passRush, roster }) {
  const identity = (gsisId, player) => {
    const entry = roster?.byGsis(gsisId)
    return { id: entry?.espnId ?? null, name: entry?.name ?? player.name ?? gsisId }
  }
  const players = [...t.players]
  const passing = players
    .filter(([, p]) => p.dropbacks > 0)
    .map(([id, p]) => {
      const row = {
        ...identity(id, p),
        dropbacks: p.dropbacks,
        epa: ratio(p.qbEpa, p.dropbacks),
        epaTotal: round(p.qbEpa, 2),
        sr: ratio(p.qbSuccesses, p.dropbacks),
        cpoe: ratio(p.cpoeSum / 100, p.cpoeCount),
      }
      if (pfr) {
        const pfrId = roster?.byGsis(id)?.pfrId
        const pressure = pfrId ? pfr.quarterback(gameId, pfrId) : undefined
        row.pressureRate = pressure ? ratio(pressure.pressured, p.dropbacks) : null
      }
      if (ngs) {
        const seconds = ngs.playerTimeToThrow(game.seasonType, game.week, id)
        row.timeToThrow = seconds === undefined ? null : round(seconds)
      }
      return row
    })
    .sort(byVolume('dropbacks'))
  const rushing = players
    .filter(([, p]) => p.rushes > 0)
    .map(([id, p]) => ({
      ...identity(id, p),
      rushes: p.rushes,
      epa: ratio(p.rushEpa, p.rushes),
      epaTotal: round(p.rushEpa, 2),
      sr: ratio(p.rushSuccesses, p.rushes),
      long: p.longRuns,
    }))
    .sort(byVolume('rushes'))
  const receiving = players
    .filter(([, p]) => p.targets > 0)
    .map(([id, p]) => ({
      ...identity(id, p),
      targets: p.targets,
      share: ratio(p.targets, t.targets),
      adot: ratio(p.airYards, p.airYardsTargets),
      yac: p.yac,
      epa: ratio(p.targetEpa, p.targets),
      epaTotal: round(p.targetEpa, 2),
      sr: ratio(p.targetSuccesses, p.targets),
    }))
    .sort(byVolume('targets'))
  const tables = { passing, rushing, receiving }
  if (passRush) {
    tables.passRush = (passRush.get(gameId, t.abbr) ?? [])
      .map(({ pfrId, name, ...values }) => {
        const entry = roster?.byPfr(pfrId)
        return { id: entry?.espnId ?? null, name: entry?.name ?? name, ...values }
      })
      .sort((a, b) => b.pressures - a.pressures || b.sacks - a.sacks || a.name.localeCompare(b.name))
  }
  return tables
}

/**
 * Sammelt Plays und fasst sie pro Saisonteil und Team zusammen – und pro Spiel und Spieler.
 * `resolveTeam` übersetzt nflverse-Kürzel in ESPN-Team-IDs. Optional kommen dazu:
 * `ftn` ({@link createFtnIndex}) für die Tendenzen, `pfr` ({@link createPressureIndex})
 * für die Pressures, `ngs` ({@link createNgsIndex}) für die Time to Throw,
 * `passRush` ({@link createPassRushIndex}) für die Pass-Rusher und `roster`
 * ({@link createRosterIndex}) für Namen und ESPN-IDs der Spieler.
 */
export function createAggregator(resolveTeam, { ftn, pfr, ngs, passRush, roster } = {}) {
  /** seasonType → { throughWeek, games, ftnGames, pressureGames, teams: Map<teamId, { games, off, def }> } */
  const seasonTypes = new Map()
  const unknownTeams = new Set()
  const seasons = new Set()
  /** nflverse-Spiel-ID → { seasonType, week, awayId, homeId, teams: Map<teamId, { off, def }> } */
  const games = new Map()
  /** Team-Spiele, deren Pressures schon gezählt sind */
  const pressureCounted = new Set()
  let plays = 0

  const team = (entry, id) => {
    let t = entry.teams.get(id)
    if (!t) {
      t = { games: new Set(), off: createSide(), def: createSide() }
      entry.teams.set(id, t)
    }
    return t
  }
  const gameTeam = (game, id, abbr) => {
    let t = game.teams.get(id)
    if (!t) {
      t = { abbr, off: createSide(), def: createSide(), players: new Map(), targets: 0 }
      game.teams.set(id, t)
    }
    return t
  }

  return {
    add(play) {
      const seasonType = SEASON_TYPES[play.season_type]
      if (!seasonType || !play.posteam || !play.defteam) return
      const offenseId = resolveTeam(play.posteam)
      const defenseId = resolveTeam(play.defteam)
      if (!offenseId || !defenseId) {
        if (!offenseId) unknownTeams.add(play.posteam)
        if (!defenseId) unknownTeams.add(play.defteam)
        return
      }
      seasons.add(play.season)
      plays++

      let entry = seasonTypes.get(seasonType)
      if (!entry) {
        entry = { throughWeek: 0, games: new Set(), ftnGames: new Set(), pressureGames: new Set(), teams: new Map() }
        seasonTypes.set(seasonType, entry)
      }
      entry.games.add(play.game_id)
      const week = num(play.week)
      if (week !== undefined && week > entry.throughWeek) entry.throughWeek = week

      const offense = team(entry, offenseId)
      const defense = team(entry, defenseId)
      offense.games.add(play.game_id)
      defense.games.add(play.game_id)

      let game = games.get(play.game_id)
      if (!game) {
        game = { seasonType, week, awayId: resolveTeam(play.away_team), homeId: resolveTeam(play.home_team), teams: new Map() }
        games.set(play.game_id, game)
      }
      const gameOffense = gameTeam(game, offenseId, play.posteam)
      const gameDefense = gameTeam(game, defenseId, play.defteam)

      const chart = ftn?.get(play.game_id, play.play_id)
      if (chart) entry.ftnGames.add(play.game_id)
      // Pressures gibt es pro Team-Spiel: einmal zählen, für die Offense und die Defense des Gegners
      const pressure = pfr?.get(play.game_id, play.posteam)
      if (pressure) {
        entry.pressureGames.add(play.game_id)
        const teamGame = `${play.game_id}|${play.posteam}`
        if (!pressureCounted.has(teamGame)) {
          pressureCounted.add(teamGame)
          for (const side of [offense.off, defense.def, gameOffense.off, gameDefense.def]) {
            side.pressured += pressure.pressured
            side.pressureSacks += pressure.sacked
          }
        }
      }
      addPlay(offense.off, play, chart, Boolean(pressure))
      addPlay(defense.def, play, chart, Boolean(pressure))
      addPlay(gameOffense.off, play, chart, Boolean(pressure))
      addPlay(gameDefense.def, play, chart, Boolean(pressure))
      addPlayerPlay(gameOffense, play)
    },

    /** nflverse-Kürzel ohne ESPN-Gegenstück (sollte leer bleiben) */
    unknownTeams,
    /** Saisons, die in den Daten vorkamen (sollte genau eine sein) */
    seasons,
    get plays() {
      return plays
    },

    result({ season, generatedAt, sourceUpdatedAt, ftnUpdatedAt, pfrUpdatedAt, ngsUpdatedAt }) {
      const withFtn = Boolean(ftn)
      const withPfr = Boolean(pfr)
      const output = {}
      for (const [seasonType, entry] of [...seasonTypes].sort(([a], [b]) => a.localeCompare(b))) {
        const teams = {}
        for (const [id, t] of [...entry.teams].sort(([a], [b]) => Number(a) - Number(b))) {
          const off = summarize(t.off, { offense: true, withFtn, withPfr })
          if (ngs) {
            const seconds = ngs.timeToThrow(seasonType, id)
            off.timeToThrow = seconds === undefined ? null : round(seconds)
          }
          teams[id] = {
            games: t.games.size,
            off,
            def: summarize(t.def, { offense: false, withFtn, withPfr }),
          }
        }
        output[seasonType] = {
          throughWeek: entry.throughWeek,
          games: entry.games.size,
          ...(withFtn && { ftnGames: entry.ftnGames.size }),
          ...(withPfr && { pressureGames: entry.pressureGames.size }),
          teams,
        }
      }
      return {
        version: FORMAT_VERSION,
        source: 'nflverse play-by-play (nflfastR)',
        season,
        generatedAt,
        sourceUpdatedAt: sourceUpdatedAt ?? null,
        ...sourceInfo({ ftn, pfr, ngs, ftnUpdatedAt, pfrUpdatedAt, ngsUpdatedAt }),
        seasonTypes: output,
      }
    },

    /**
     * Werte pro Spiel für die Spielseite. Schlüssel: Saisonteil, Gast- und Heimteam
     * (ESPN-IDs), z. B. "2-6-26" – ein Duell mit demselben Heimteam gibt es pro
     * Saisonteil nur einmal, und so findet die App das Spiel ohne Wochen-Umrechnung.
     */
    gameResult({ season, generatedAt, sourceUpdatedAt, ftnUpdatedAt, pfrUpdatedAt, ngsUpdatedAt }) {
      const options = { offense: true, withFtn: Boolean(ftn), withPfr: Boolean(pfr) }
      const output = {}
      for (const [gameId, game] of [...games].sort(([a], [b]) => a.localeCompare(b))) {
        const sideOf = (teamId) => {
          const t = game.teams.get(teamId)
          const off = pick(summarize(t.off, options), GAME_OFFENSE_KEYS)
          if (t.off.neutralPlays < MIN_GAME_NEUTRAL_PLAYS) off.proe = null
          if (ngs) {
            const seconds = ngs.timeToThrowInWeek(game.seasonType, game.week, teamId)
            off.timeToThrow = seconds === undefined ? null : round(seconds)
          }
          return { team: teamId, off, def: pick(summarize(t.def, { ...options, offense: false }), GAME_DEFENSE_KEYS) }
        }
        const key = gameKey(game)
        if (key) output[key] = { id: gameId, week: game.week, away: sideOf(game.awayId), home: sideOf(game.homeId) }
      }
      return {
        version: GAME_FORMAT_VERSION,
        source: 'nflverse play-by-play (nflfastR)',
        season,
        generatedAt,
        sourceUpdatedAt: sourceUpdatedAt ?? null,
        ...sourceInfo({ ftn, pfr, ngs, ftnUpdatedAt, pfrUpdatedAt, ngsUpdatedAt }),
        games: output,
      }
    },

    /**
     * Spielerwerte – eine Datei pro Spiel, Schlüssel wie bei den Werten pro Spiel.
     * Je Team: Passing, Laufspiel und Passempfang der Offense, dazu die Pass-Rusher.
     */
    playerResult({ season, generatedAt, sourceUpdatedAt }) {
      const output = {}
      for (const [gameId, game] of [...games].sort(([a], [b]) => a.localeCompare(b))) {
        const key = gameKey(game)
        if (!key) continue
        const context = { gameId, game, pfr, ngs, passRush, roster }
        const sideOf = (teamId) => ({ team: teamId, ...playerTables(game.teams.get(teamId), context) })
        output[key] = {
          version: PLAYER_FORMAT_VERSION,
          source: 'nflverse play-by-play (nflfastR)',
          season,
          generatedAt,
          sourceUpdatedAt: sourceUpdatedAt ?? null,
          id: gameId,
          week: game.week,
          away: sideOf(game.awayId),
          home: sideOf(game.homeId),
        }
      }
      return output
    },
  }
}
