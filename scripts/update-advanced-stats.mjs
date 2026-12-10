#!/usr/bin/env node
/**
 * Berechnet Advanced Stats (EPA, Success Rate & Co.) aller Teams aus den
 * Play-by-Play-Daten von nflverse und schreibt sie nach public/data/advanced-stats.json,
 * die Werte pro Spiel (für die Spielseite) nach public/data/game-stats.json und die Werte
 * der Spieler je Spiel nach public/data/games/<Saison>/<Spiel>.json.
 * Dazu kommen – ebenfalls von nflverse, täglich aktualisiert – Tendenzen (Play Action,
 * Motion, Blitz …) aus dem FTN-Charting, Pressures aus den Advanced Stats von Pro Football
 * Reference, die Time to Throw aus den NFL Next Gen Stats und die Roster (Namen, ESPN-IDs).
 *
 * Läuft im Deploy-Workflow vor dem Build, in der Saison zusätzlich täglich per
 * Zeitplan: nflverse baut die Play-by-Play-Daten jeden Tag neu. Die App lädt die
 * Datei zur Laufzeit von der eigenen Domain – die nflverse-Downloads haben keine
 * CORS-Header und wären für den Browser ohnehin zu groß.
 *
 * Schlägt die Berechnung fehl, wird die zuletzt veröffentlichte Datei übernommen,
 * damit ein Ausfall bei nflverse die Werte nicht von der Seite nimmt. Das Skript
 * bricht den Build nie ab – ohne Datei blendet die App die Werte aus. Die
 * Zusatzquellen sind eine Zugabe: Fehlt eine, gibt es die übrigen Werte trotzdem.
 *
 * Aufruf: npm run update:advanced            (laufende Saison)
 *         npm run update:advanced -- --season 2025
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
  FORMAT_VERSION,
  GAME_FORMAT_VERSION,
  PLAYER_FORMAT_VERSION,
  createAggregator,
  createFtnIndex,
  createNgsIndex,
  createPassRushIndex,
  createPlayParser,
  createPressureIndex,
  createRosterIndex,
  createTeamResolver,
  currentSeason,
} from './lib/advanced-stats.mjs'

const OUT = fileURLToPath(new URL('../public/data/advanced-stats.json', import.meta.url))
const GAMES_OUT = fileURLToPath(new URL('../public/data/game-stats.json', import.meta.url))
/** Spielerwerte: eine Datei pro Spiel, damit die Spielseite nur ein paar KB lädt */
const PLAYERS_DIR = fileURLToPath(new URL('../public/data/games', import.meta.url))
const TEAMS = fileURLToPath(new URL('../src/data/teams.json', import.meta.url))
const CNAME = fileURLToPath(new URL('../public/CNAME', import.meta.url))
const RELEASES = 'https://github.com/nflverse/nflverse-data/releases/download'
const pbpUrl = (season) => `${RELEASES}/pbp/play_by_play_${season}.csv.gz`
const ftnUrl = (season) => `${RELEASES}/ftn_charting/ftn_charting_${season}.csv`
const pfrUrl = (season) => `${RELEASES}/pfr_advstats/advstats_week_pass_${season}.csv`
const pfrDefUrl = (season) => `${RELEASES}/pfr_advstats/advstats_week_def_${season}.csv`
const rosterUrl = (season) => `${RELEASES}/rosters/roster_${season}.csv`
/** Alle Saisons in einer Datei – nflverse veröffentlicht keine Datei pro Saison */
const NGS_URL = `${RELEASES}/nextgen_stats/ngs_passing.csv.gz`
const DOWNLOAD_TIMEOUT = 5 * 60_000
const OPTIONAL_ATTEMPTS = 2

/** Die Saison ist (noch) nicht veröffentlicht – dann lohnt ein Blick auf die vorherige. */
class NotPublishedError extends Error {}

function warn(message) {
  // In GitHub Actions als Annotation am Workflow-Lauf sichtbar
  if (process.env.GITHUB_ACTIONS === 'true') console.log(`::warning title=Advanced Stats::${message}`)
  else console.warn(`⚠ ${message}`)
}

function lastModified(res) {
  const value = res.headers.get('last-modified')
  return value ? new Date(value).toISOString() : undefined
}

/**
 * Lädt eine Zusatzquelle (FTN-Charting, PFR, Next Gen Stats, Roster) in einen Index –
 * oder `undefined`, wenn es sie (noch) nicht gibt oder der Download auch im zweiten
 * Anlauf scheitert. `without` sagt im Log, was dann fehlt.
 */
async function loadOptional({ label, without, url, createIndex }) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) })
      if (res.status === 404) {
        console.log(`ℹ ${label} ist (noch) nicht veröffentlicht – ${without}`)
        return undefined
      }
      if (!res.ok || !res.body) throw new Error(`nflverse antwortete mit HTTP ${res.status}`)
      const index = createIndex()
      let body = res.body
      if (url.endsWith('.gz')) body = body.pipeThrough(new DecompressionStream('gzip'))
      for await (const chunk of body.pipeThrough(new TextDecoderStream())) index.push(chunk)
      index.end()
      return { index, updatedAt: lastModified(res) }
    } catch (error) {
      if (attempt < OPTIONAL_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 5_000))
        continue
      }
      warn(`${label} konnte nicht geladen werden – ${without} (${error.message})`)
      return undefined
    }
  }
}

async function buildSeason(season, resolveTeam) {
  const ftn = await loadOptional({
    label: `FTN-Charting ${season}`,
    without: 'keine Tendenzen aus dem Charting',
    url: ftnUrl(season),
    createIndex: createFtnIndex,
  })
  const pfr = await loadOptional({
    label: `PFR-Advanced-Stats ${season}`,
    without: 'keine Pressure-Werte',
    url: pfrUrl(season),
    createIndex: createPressureIndex,
  })
  const ngs = await loadOptional({
    label: 'Next Gen Stats',
    without: 'keine Time to Throw',
    url: NGS_URL,
    createIndex: () => createNgsIndex(resolveTeam, season),
  })
  const passRush = await loadOptional({
    label: `PFR-Advanced-Stats Defense ${season}`,
    without: 'keine Pass-Rusher in den Spielerwerten',
    url: pfrDefUrl(season),
    createIndex: createPassRushIndex,
  })
  const roster = await loadOptional({
    label: `Roster ${season}`,
    without: 'Spieler ohne Link zur Spielerseite und mit Kurznamen',
    url: rosterUrl(season),
    createIndex: createRosterIndex,
  })
  const res = await fetch(pbpUrl(season), { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) })
  if (res.status === 404) throw new NotPublishedError(`Play-by-Play ${season} ist (noch) nicht veröffentlicht`)
  if (!res.ok || !res.body) throw new Error(`nflverse antwortete mit HTTP ${res.status}`)

  const aggregator = createAggregator(resolveTeam, {
    ftn: ftn?.index,
    pfr: pfr?.index,
    ngs: ngs?.index,
    passRush: passRush?.index,
    roster: roster?.index,
  })
  const parser = createPlayParser((play) => aggregator.add(play))
  const text = res.body.pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream())
  for await (const chunk of text) parser.push(chunk)
  parser.end()

  if (aggregator.unknownTeams.size > 0) {
    warn(`Unbekannte Team-Kürzel ignoriert: ${[...aggregator.unknownTeams].join(', ')}`)
  }
  const foreign = [...aggregator.seasons].filter((s) => Number(s) !== season)
  if (foreign.length > 0) throw new Error(`Datei enthält fremde Saisons: ${foreign.join(', ')}`)
  if (aggregator.plays === 0) throw new NotPublishedError(`Saison ${season} enthält noch keine Plays`)

  const meta = {
    season,
    generatedAt: new Date().toISOString(),
    sourceUpdatedAt: lastModified(res),
    ftnUpdatedAt: ftn?.updatedAt,
    pfrUpdatedAt: pfr?.updatedAt,
    ngsUpdatedAt: ngs?.updatedAt,
  }
  const data = aggregator.result(meta)
  const total = (key) => Object.values(data.seasonTypes).reduce((sum, entry) => sum + (entry[key] ?? 0), 0)
  if (ftn && ftn.index.size > 0 && total('ftnGames') === 0) {
    warn(`FTN-Charting ${season} passt zu keinem Spiel – Verknüpfung über Spiel- und Play-ID prüfen`)
  }
  if (pfr && pfr.index.size > 0 && total('pressureGames') === 0) {
    warn(`PFR-Advanced-Stats ${season} passen zu keinem Spiel – Verknüpfung über Spiel-ID und Team prüfen`)
  }
  if (ngs && ngs.index.unknownTeams.size > 0) {
    warn(`Unbekannte Team-Kürzel in den Next Gen Stats ignoriert: ${[...ngs.index.unknownTeams].join(', ')}`)
  }
  const games = aggregator.gameResult(meta)
  const gameCount = Object.keys(games.games).length
  const expected = total('games')
  if (gameCount < expected) warn(`Nur ${gameCount} von ${expected} Spielen mit Werten pro Spiel – Heim-/Gastteam prüfen`)
  const players = aggregator.playerResult(meta)
  if (passRush && passRush.index.size > 0 && Object.values(players).every((g) => g.away.passRush.length + g.home.passRush.length === 0)) {
    warn(`PFR-Advanced-Stats Defense ${season} passen zu keinem Spiel – Verknüpfung über Spiel-ID und Team prüfen`)
  }
  return { data, games, players }
}

/** Fallback: die aktuell veröffentlichte Datei der Seite übernehmen. */
async function fetchPublished(file, version) {
  const host = (await readFile(CNAME, 'utf8')).trim()
  const url = `https://${host}/data/${file}`
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status} von ${url}`)
  const data = await res.json()
  if (data?.version !== version) throw new Error(`unbekanntes Format (Version ${data?.version})`)
  return data
}

/** Fallback für die Spielerwerte: die veröffentlichten Dateien aller Spiele aus game-stats.json */
async function fetchPublishedPlayers(games) {
  const keys = Object.keys(games.games)
  const players = {}
  let failed = 0
  // Ein paar Downloads gleichzeitig – es sind bis zu 285 kleine Dateien
  const queue = [...keys]
  const worker = async () => {
    for (let key = queue.shift(); key; key = queue.shift()) {
      try {
        players[key] = await fetchPublished(`games/${games.season}/${key}.json`, PLAYER_FORMAT_VERSION)
      } catch {
        failed++
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker))
  if (failed > 0) warn(`${failed} von ${keys.length} Spielerdateien konnten nicht übernommen werden.`)
  return players
}

function logSummary(data) {
  const lines = [`✔ Advanced Stats ${data.season} → ${OUT}`]
  for (const [seasonType, entry] of Object.entries(data.seasonTypes)) {
    const teams = Object.values(entry.teams)
    const plays = teams.reduce((sum, t) => sum + t.off.plays, 0)
    const epa = teams.reduce((sum, t) => sum + (t.off.epa ?? 0) * t.off.plays, 0) / (plays || 1)
    const sr = teams.reduce((sum, t) => sum + (t.off.sr ?? 0) * t.off.plays, 0) / (plays || 1)
    const charted = teams.reduce((sum, t) => sum + (t.off.charted ?? 0), 0)
    const withTimeToThrow = teams.filter((t) => typeof t.off.timeToThrow === 'number').length
    lines.push(
      `  ${seasonType === '3' ? 'Playoffs' : `Regular Season bis Woche ${entry.throughWeek}`}: ` +
        `${entry.games} Spiele, ${teams.length} Teams, ${plays} Plays · ` +
        `Liga: EPA/Play ${epa.toFixed(3)}, Success Rate ${(sr * 100).toFixed(1)} %`,
      `    FTN-Charting: ${entry.ftnGames === undefined ? '–' : `${entry.ftnGames} Spiele, ${charted} Plays`} · ` +
        `Pressure (PFR): ${entry.pressureGames === undefined ? '–' : `${entry.pressureGames} Spiele`} · ` +
        `Time to Throw (NGS): ${data.ngs ? `${withTimeToThrow} Teams` : '–'}`,
    )
  }
  console.log(lines.join('\n'))
}

const { values } = parseArgs({ options: { season: { type: 'string' } } })
const resolveTeam = createTeamResolver(JSON.parse(await readFile(TEAMS, 'utf8')))
const seasons = values.season ? [Number(values.season)] : [currentSeason(), currentSeason() - 1]

let data
let games
let players
for (const season of seasons) {
  try {
    ;({ data, games, players } = await buildSeason(season, resolveTeam))
    break
  } catch (error) {
    if (error instanceof NotPublishedError) {
      console.log(`ℹ ${error.message}`)
      continue
    }
    warn(`Play-by-Play ${season} konnte nicht ausgewertet werden: ${error.message}`)
    break
  }
}

if (!data) {
  try {
    data = await fetchPublished('advanced-stats.json', FORMAT_VERSION)
    warn(`Übernehme die zuletzt veröffentlichten Advanced Stats (Stand ${data.generatedAt}).`)
  } catch (error) {
    warn(`Keine Advanced Stats verfügbar – die App blendet sie aus (${error.message}).`)
  }
  try {
    games = await fetchPublished('game-stats.json', GAME_FORMAT_VERSION)
    players = await fetchPublishedPlayers(games)
  } catch (error) {
    warn(`Keine Werte pro Spiel verfügbar – die Spielseite blendet sie aus (${error.message}).`)
  }
}

if (data) {
  await mkdir(dirname(OUT), { recursive: true })
  await writeFile(OUT, `${JSON.stringify(data)}\n`)
  logSummary(data)
}
if (games) {
  await mkdir(dirname(GAMES_OUT), { recursive: true })
  await writeFile(GAMES_OUT, `${JSON.stringify(games)}\n`)
  console.log(`✔ Werte pro Spiel → ${GAMES_OUT}: ${Object.keys(games.games).length} Spiele`)
}
if (games && players) {
  // Alte Dateien (etwa der Vorsaison) entfernen – veröffentlicht wird genau dieser Stand
  await rm(PLAYERS_DIR, { recursive: true, force: true })
  const dir = join(PLAYERS_DIR, String(games.season))
  await mkdir(dir, { recursive: true })
  const entries = Object.entries(players)
  for (const [key, value] of entries) await writeFile(join(dir, `${key}.json`), `${JSON.stringify(value)}\n`)
  console.log(`✔ Spielerwerte → ${dir}: ${entries.length} Spiele`)
}
