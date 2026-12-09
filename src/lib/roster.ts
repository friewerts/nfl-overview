import type { RosterGroup, RosterPlayer } from '../api/types'

/**
 * Positionsgruppen in der üblichen Kader-Reihenfolge (Offense → Defense →
 * Special Teams). Die Reihenfolge der Kürzel innerhalb einer Gruppe bestimmt
 * auch die Sortierung darin (z. B. Tackles vor Guards vor Centern).
 */
const POSITION_GROUPS: { key: string; label: string; positions: string[] }[] = [
  { key: 'QB', label: 'Quarterbacks', positions: ['QB'] },
  { key: 'RB', label: 'Running Backs', positions: ['RB', 'HB', 'FB'] },
  { key: 'WR', label: 'Wide Receivers', positions: ['WR'] },
  { key: 'TE', label: 'Tight Ends', positions: ['TE'] },
  { key: 'OL', label: 'Offensive Line', positions: ['OT', 'T', 'LT', 'RT', 'G', 'OG', 'LG', 'RG', 'C', 'OL'] },
  { key: 'DL', label: 'Defensive Line', positions: ['DE', 'EDGE', 'DT', 'NT', 'DL'] },
  { key: 'LB', label: 'Linebackers', positions: ['LB', 'OLB', 'ILB', 'MLB'] },
  { key: 'CB', label: 'Cornerbacks', positions: ['CB', 'DB'] },
  { key: 'S', label: 'Safeties', positions: ['S', 'FS', 'SS'] },
  { key: 'ST', label: 'Special Teams', positions: ['PK', 'K', 'P', 'LS', 'KR', 'PR'] },
]

const OTHER_GROUP = { key: 'OTHER', label: 'Sonstige' }

/** ESPN-Gruppen des aktiven Kaders; alles andere (IR, Practice Squad, …) bleibt eine eigene Liste. */
const ACTIVE_UNITS = new Set(['offense', 'defense', 'specialTeam'])

const groupByPosition = new Map<string, string>()
const positionRank = new Map<string, number>()
for (const group of POSITION_GROUPS) {
  for (const pos of group.positions) {
    groupByPosition.set(pos, group.key)
    positionRank.set(pos, positionRank.size)
  }
}

/** Kürzel der Positionsgruppe eines Spielers, z. B. "OL" für "G". */
export function positionGroupKey(position: string): string {
  return groupByPosition.get(position.toUpperCase()) ?? OTHER_GROUP.key
}

function jerseyNumber(p: RosterPlayer): number {
  const n = Number.parseInt(p.jersey ?? '', 10)
  return Number.isNaN(n) ? Number.POSITIVE_INFINITY : n
}

function byPositionThenJersey(a: RosterPlayer, b: RosterPlayer): number {
  const rank = (p: RosterPlayer) => positionRank.get(p.position.toUpperCase()) ?? Number.POSITIVE_INFINITY
  return rank(a) - rank(b) || jerseyNumber(a) - jerseyNumber(b) || a.name.localeCompare(b.name)
}

/**
 * Ordnet den aktiven Kader nach Positionsgruppen (QB, RB, WR, …) statt nach
 * Offense/Defense/Special Teams. Reserve-Listen wie Injured Reserve oder
 * Practice Squad bleiben eigene Abschnitte am Ende, darin nach Position sortiert.
 */
export function groupRosterByPosition(groups: RosterGroup[]): RosterGroup[] {
  const buckets = new Map<string, RosterPlayer[]>()
  const seen = new Set<string>()
  for (const group of groups) {
    if (!ACTIVE_UNITS.has(group.key)) continue
    for (const player of group.players) {
      if (seen.has(player.id)) continue
      seen.add(player.id)
      const key = positionGroupKey(player.position)
      buckets.set(key, [...(buckets.get(key) ?? []), player])
    }
  }

  const positionGroups = [...POSITION_GROUPS, OTHER_GROUP].map((def) => ({
    key: def.key,
    label: def.label,
    players: (buckets.get(def.key) ?? []).sort(byPositionThenJersey),
  }))
  const reserveGroups = groups
    .filter((g) => !ACTIVE_UNITS.has(g.key))
    .map((g) => ({ ...g, players: [...g.players].sort(byPositionThenJersey) }))

  return [...positionGroups, ...reserveGroups].filter((g) => g.players.length > 0)
}
