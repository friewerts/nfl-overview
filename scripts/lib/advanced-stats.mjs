/**
 * Advanced Stats aus den Play-by-Play-Daten von nflverse (EPA-Modell von nflfastR):
 * EPA, Success Rate & Co. pro Team – für die Offense und die Defense (zugelassene
 * Werte), getrennt nach Regular Season und Playoffs.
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
 */

/** Version des JSON-Formats – die App liest nur diese */
export const FORMAT_VERSION = 1

/** nflverse `season_type` → Saisonteil wie bei ESPN (2 = Regular Season, 3 = Playoffs) */
const SEASON_TYPES = { REG: '2', POST: '3' }

/** nflverse-Kürzel, die von ESPN abweichen */
const ABBR_ALIASES = { LA: 'LAR', WAS: 'WSH' }

/** Spalten der Play-by-Play-CSV, die die Auswertung liest */
export const COLUMNS = [
  'game_id',
  'season',
  'season_type',
  'week',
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
 * Liest Play-by-Play-CSV und ruft `onPlay` mit einem Objekt aus den Spalten von
 * {@link COLUMNS} auf. Fehlt eine Spalte, wirft `push` einen Fehler – lieber gar
 * keine Werte als falsche.
 */
export function createPlayParser(onPlay) {
  let indices
  return createCsvParser((record) => {
    if (!indices) {
      const position = new Map(record.map((name, i) => [name, i]))
      const missing = COLUMNS.filter((name) => !position.has(name))
      if (missing.length > 0) throw new Error(`Spalten fehlen in der Play-by-Play-CSV: ${missing.join(', ')}`)
      indices = COLUMNS.map((name) => position.get(name))
      return
    }
    const play = {}
    for (let i = 0; i < COLUMNS.length; i++) play[COLUMNS[i]] = record[indices[i]] ?? ''
    onPlay(play)
  })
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
  }
}

const SCRIMMAGE_PLAY_TYPES = new Set(['pass', 'run', 'field_goal', 'qb_kneel', 'qb_spike'])

/** Zählt ein Play für eine Seite (Offense des Ballbesitzers bzw. Defense des Gegners). */
function addPlay(side, p) {
  if (p.two_point_attempt === '1') return
  const isDropback = p.pass === '1'
  const isRush = p.rush === '1' && !isDropback
  const epa = num(p.epa)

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

function round(value, digits = 4) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function ratio(numerator, denominator) {
  return denominator > 0 ? round(numerator / denominator) : null
}

/** Kennzahlen einer Seite; fehlende Werte sind `null` (unbekannt ist nicht 0). */
function summarize(side, { offense }) {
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
  return stats
}

/**
 * Sammelt Plays und fasst sie pro Saisonteil und Team zusammen.
 * `resolveTeam` übersetzt nflverse-Kürzel in ESPN-Team-IDs.
 */
export function createAggregator(resolveTeam) {
  /** seasonType → { throughWeek, games, teams: Map<teamId, { games, off, def }> } */
  const seasonTypes = new Map()
  const unknownTeams = new Set()
  const seasons = new Set()
  let plays = 0

  const team = (entry, id) => {
    let t = entry.teams.get(id)
    if (!t) {
      t = { games: new Set(), off: createSide(), def: createSide() }
      entry.teams.set(id, t)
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
        entry = { throughWeek: 0, games: new Set(), teams: new Map() }
        seasonTypes.set(seasonType, entry)
      }
      entry.games.add(play.game_id)
      const week = num(play.week)
      if (week !== undefined && week > entry.throughWeek) entry.throughWeek = week

      const offense = team(entry, offenseId)
      const defense = team(entry, defenseId)
      offense.games.add(play.game_id)
      defense.games.add(play.game_id)
      addPlay(offense.off, play)
      addPlay(defense.def, play)
    },

    /** nflverse-Kürzel ohne ESPN-Gegenstück (sollte leer bleiben) */
    unknownTeams,
    /** Saisons, die in den Daten vorkamen (sollte genau eine sein) */
    seasons,
    get plays() {
      return plays
    },

    result({ season, generatedAt, sourceUpdatedAt }) {
      const output = {}
      for (const [seasonType, entry] of [...seasonTypes].sort(([a], [b]) => a.localeCompare(b))) {
        const teams = {}
        for (const [id, t] of [...entry.teams].sort(([a], [b]) => Number(a) - Number(b))) {
          teams[id] = {
            games: t.games.size,
            off: summarize(t.off, { offense: true }),
            def: summarize(t.def, { offense: false }),
          }
        }
        output[seasonType] = { throughWeek: entry.throughWeek, games: entry.games.size, teams }
      }
      return {
        version: FORMAT_VERSION,
        source: 'nflverse play-by-play (nflfastR)',
        season,
        generatedAt,
        sourceUpdatedAt: sourceUpdatedAt ?? null,
        seasonTypes: output,
      }
    },
  }
}
