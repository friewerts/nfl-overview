import teamsData from '../data/teams.json'

export type ConferenceAbbr = 'AFC' | 'NFC'
export type DivisionName = 'East' | 'North' | 'South' | 'West'

export interface TeamMeta {
  id: string
  abbr: string
  slug: string
  location: string
  name: string
  displayName: string
  shortName: string
  color: string
  altColor: string
  logo: string
  logoDark: string
  conference: ConferenceAbbr
  division: DivisionName
}

export const TEAMS = teamsData as TeamMeta[]

const byId = new Map(TEAMS.map((t) => [t.id, t]))
const byAbbr = new Map(TEAMS.map((t) => [t.abbr.toLowerCase(), t]))

export function teamById(id: string | undefined | null): TeamMeta | undefined {
  return id ? byId.get(String(id)) : undefined
}

export function teamByAbbr(abbr: string | undefined | null): TeamMeta | undefined {
  return abbr ? byAbbr.get(abbr.toLowerCase()) : undefined
}

export const CONFERENCES: ConferenceAbbr[] = ['AFC', 'NFC']
export const DIVISIONS: DivisionName[] = ['East', 'North', 'South', 'West']

export function teamsInDivision(conference: ConferenceAbbr, division: DivisionName): TeamMeta[] {
  return TEAMS.filter((t) => t.conference === conference && t.division === division)
}

/** URL-freundlicher Pfad zur Teamseite, z. B. /teams/kc */
export function teamPath(team: { abbr: string }): string {
  return `/teams/${team.abbr.toLowerCase()}`
}
