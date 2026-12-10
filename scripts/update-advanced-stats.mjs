#!/usr/bin/env node
/**
 * Berechnet Advanced Stats (EPA, Success Rate & Co.) aller Teams aus den
 * Play-by-Play-Daten von nflverse und schreibt sie nach public/data/advanced-stats.json.
 * Dazu kommen Tendenzen (Play Action, Motion, Blitz …) aus dem FTN-Charting, das
 * nflverse ebenfalls täglich veröffentlicht.
 *
 * Läuft im Deploy-Workflow vor dem Build, in der Saison zusätzlich täglich per
 * Zeitplan: nflverse baut die Play-by-Play-Daten jeden Tag neu. Die App lädt die
 * Datei zur Laufzeit von der eigenen Domain – die nflverse-Downloads haben keine
 * CORS-Header und wären für den Browser ohnehin zu groß.
 *
 * Schlägt die Berechnung fehl, wird die zuletzt veröffentlichte Datei übernommen,
 * damit ein Ausfall bei nflverse die Werte nicht von der Seite nimmt. Das Skript
 * bricht den Build nie ab – ohne Datei blendet die App die Werte aus. Die Tendenzen
 * sind eine Zugabe: Fehlt das FTN-Charting, gibt es die übrigen Werte trotzdem.
 *
 * Aufruf: npm run update:advanced            (laufende Saison)
 *         npm run update:advanced -- --season 2025
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import {
  FORMAT_VERSION,
  createAggregator,
  createFtnIndex,
  createPlayParser,
  createTeamResolver,
  currentSeason,
} from './lib/advanced-stats.mjs'

const OUT = fileURLToPath(new URL('../public/data/advanced-stats.json', import.meta.url))
const TEAMS = fileURLToPath(new URL('../src/data/teams.json', import.meta.url))
const CNAME = fileURLToPath(new URL('../public/CNAME', import.meta.url))
const pbpUrl = (season) =>
  `https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_${season}.csv.gz`
const ftnUrl = (season) =>
  `https://github.com/nflverse/nflverse-data/releases/download/ftn_charting/ftn_charting_${season}.csv`
const DOWNLOAD_TIMEOUT = 5 * 60_000
const FTN_ATTEMPTS = 2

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
 * FTN-Charting einer Saison als Index für die Tendenzen – oder `undefined`, wenn es
 * (noch) keins gibt oder der Download auch im zweiten Anlauf scheitert.
 */
async function loadFtn(season) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(ftnUrl(season), { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) })
      if (res.status === 404) {
        console.log(`ℹ FTN-Charting ${season} ist (noch) nicht veröffentlicht – keine Tendenzen`)
        return undefined
      }
      if (!res.ok || !res.body) throw new Error(`nflverse antwortete mit HTTP ${res.status}`)
      const index = createFtnIndex()
      for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) index.push(chunk)
      index.end()
      return { index, updatedAt: lastModified(res) }
    } catch (error) {
      if (attempt < FTN_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, 5_000))
        continue
      }
      warn(`FTN-Charting ${season} konnte nicht geladen werden – keine Tendenzen (${error.message})`)
      return undefined
    }
  }
}

async function buildSeason(season, resolveTeam) {
  const ftn = await loadFtn(season)
  const res = await fetch(pbpUrl(season), { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT) })
  if (res.status === 404) throw new NotPublishedError(`Play-by-Play ${season} ist (noch) nicht veröffentlicht`)
  if (!res.ok || !res.body) throw new Error(`nflverse antwortete mit HTTP ${res.status}`)

  const aggregator = createAggregator(resolveTeam, { ftn: ftn?.index })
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

  const data = aggregator.result({
    season,
    generatedAt: new Date().toISOString(),
    sourceUpdatedAt: lastModified(res),
    ftnUpdatedAt: ftn?.updatedAt,
  })
  const ftnGames = Object.values(data.seasonTypes).reduce((sum, entry) => sum + (entry.ftnGames ?? 0), 0)
  if (ftn && ftn.index.size > 0 && ftnGames === 0) {
    warn(`FTN-Charting ${season} passt zu keinem Spiel – Verknüpfung über Spiel- und Play-ID prüfen`)
  }
  return data
}

/** Fallback: die aktuell veröffentlichte Datei der Seite übernehmen. */
async function fetchPublished() {
  const host = (await readFile(CNAME, 'utf8')).trim()
  const url = `https://${host}/data/advanced-stats.json`
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`HTTP ${res.status} von ${url}`)
  const data = await res.json()
  if (data?.version !== FORMAT_VERSION) throw new Error(`unbekanntes Format (Version ${data?.version})`)
  return data
}

function logSummary(data) {
  const lines = [`✔ Advanced Stats ${data.season} → ${OUT}`]
  for (const [seasonType, entry] of Object.entries(data.seasonTypes)) {
    const teams = Object.values(entry.teams)
    const plays = teams.reduce((sum, t) => sum + t.off.plays, 0)
    const epa = teams.reduce((sum, t) => sum + (t.off.epa ?? 0) * t.off.plays, 0) / (plays || 1)
    const sr = teams.reduce((sum, t) => sum + (t.off.sr ?? 0) * t.off.plays, 0) / (plays || 1)
    const charted = teams.reduce((sum, t) => sum + (t.off.charted ?? 0), 0)
    lines.push(
      `  ${seasonType === '3' ? 'Playoffs' : `Regular Season bis Woche ${entry.throughWeek}`}: ` +
        `${entry.games} Spiele, ${teams.length} Teams, ${plays} Plays · ` +
        `Liga: EPA/Play ${epa.toFixed(3)}, Success Rate ${(sr * 100).toFixed(1)} %` +
        (entry.ftnGames === undefined
          ? ' · ohne FTN-Charting'
          : ` · FTN-Charting: ${entry.ftnGames} Spiele, ${charted} Plays`),
    )
  }
  console.log(lines.join('\n'))
}

const { values } = parseArgs({ options: { season: { type: 'string' } } })
const resolveTeam = createTeamResolver(JSON.parse(await readFile(TEAMS, 'utf8')))
const seasons = values.season ? [Number(values.season)] : [currentSeason(), currentSeason() - 1]

let data
for (const season of seasons) {
  try {
    data = await buildSeason(season, resolveTeam)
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
    data = await fetchPublished()
    warn(`Übernehme die zuletzt veröffentlichten Advanced Stats (Stand ${data.generatedAt}).`)
  } catch (error) {
    warn(`Keine Advanced Stats verfügbar – die App blendet sie aus (${error.message}).`)
  }
}

if (data) {
  await mkdir(dirname(OUT), { recursive: true })
  await writeFile(OUT, `${JSON.stringify(data)}\n`)
  logSummary(data)
}
