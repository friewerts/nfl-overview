#!/usr/bin/env node
/**
 * Lädt die Stammdaten aller 32 NFL-Teams (Name, Farben, Logos, Conference/Division)
 * von der öffentlichen ESPN-API und schreibt sie nach src/data/teams.json.
 *
 * Hintergrund: Der ESPN-Endpunkt /teams liefert keine CORS-Header und kann daher
 * nicht direkt im Browser abgefragt werden. Da sich die Stammdaten kaum ändern,
 * werden sie zur Build-Zeit eingebettet.
 *
 * Aufruf: npm run update:teams
 */
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl'
const OUT = fileURLToPath(new URL('../src/data/teams.json', import.meta.url))

async function getJson(url) {
  const res = await fetch(url, { headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} – ${url}`)
  return res.json()
}

function pickLogo(logos, rel) {
  const match = logos.find((l) => rel.every((r) => l.rel.includes(r)) && l.rel.length === rel.length)
  return match?.href ?? logos.find((l) => rel.every((r) => l.rel.includes(r)))?.href
}

function hex(color) {
  return color ? `#${color.replace(/^#/, '').toLowerCase()}` : '#6b7280'
}

const [teamsRes, groupsRes] = await Promise.all([getJson(`${BASE}/teams`), getJson(`${BASE}/groups`)])

/** abbreviation -> { conference, division } */
const divisionByAbbr = new Map()
for (const conference of groupsRes.groups) {
  for (const division of conference.children ?? []) {
    for (const team of division.teams ?? []) {
      divisionByAbbr.set(team.abbreviation, {
        conference: conference.abbreviation,
        division: division.name.replace(`${conference.abbreviation} `, ''),
      })
    }
  }
}

const teams = teamsRes.sports[0].leagues[0].teams
  .map(({ team }) => {
    const group = divisionByAbbr.get(team.abbreviation)
    if (!group) throw new Error(`Keine Division für ${team.abbreviation} gefunden`)
    return {
      id: team.id,
      abbr: team.abbreviation,
      slug: team.slug,
      location: team.location,
      name: team.name,
      displayName: team.displayName,
      shortName: team.shortDisplayName,
      color: hex(team.color),
      altColor: hex(team.alternateColor),
      logo: pickLogo(team.logos, ['full', 'default']),
      logoDark: pickLogo(team.logos, ['full', 'dark']),
      conference: group.conference,
      division: group.division,
    }
  })
  .sort((a, b) => a.displayName.localeCompare(b.displayName))

if (teams.length !== 32) throw new Error(`Erwartet 32 Teams, erhalten ${teams.length}`)

await writeFile(OUT, `${JSON.stringify(teams, null, 2)}\n`)
console.log(`✔ ${teams.length} Teams nach ${OUT} geschrieben`)
