/**
 * Katalog der Advanced Stats (nflverse): Bezeichnungen, Erklärungen, Formatierung
 * und Wertung – gemeinsam genutzt von den Team-Rankings und der Team-Seite.
 * Wie die Werte berechnet werden, steht in scripts/lib/advanced-stats.mjs.
 */
import type { AdvancedSeasonStats, AdvancedSideStats, AdvancedStats, AdvancedTeamStats } from '../api/types'
import { formatDecimal, formatPercent, formatSignedDecimal } from './format'
import { rankAmong, type Direction } from './ranking'

export type AdvancedSide = 'off' | 'def'

export type AdvancedMetricKey = keyof Pick<
  AdvancedSideStats,
  'epa' | 'sr' | 'passEpa' | 'passSr' | 'rushEpa' | 'rushSr' | 'explosive' | 'cpoe' | 'rzTd' | 'sackRate' | 'proe'
>

export interface AdvancedMetric {
  key: AdvancedMetricKey
  /** Spaltenkopf der Rangliste */
  short: string
  /** Bezeichnung auf der Team-Seite und im Glossar */
  label: string
  description: string
  /** epa: Punkte pro Play · rate: Anteil · delta: Abweichung in Prozentpunkten */
  kind: 'epa' | 'rate' | 'delta'
  /** Wertung aus Sicht der Offense, die Defense ist das Spiegelbild; null = Tendenz ohne Wertung */
  offenseHigherIsBetter: Direction
  offenseOnly?: boolean
}

export const ADVANCED_METRICS: AdvancedMetric[] = [
  {
    key: 'epa',
    short: 'EPA/P',
    label: 'EPA pro Play',
    description:
      'Expected Points Added: um wie viele Punkte ein Play die zu erwartenden Punkte im Schnitt verändert – gemessen an Down, Distanz und Feldposition. Der Liga-Schnitt liegt nahe 0.',
    kind: 'epa',
    offenseHigherIsBetter: true,
  },
  {
    key: 'sr',
    short: 'SR %',
    label: 'Success Rate',
    description: 'Anteil der Plays mit positivem EPA – also der Plays, die die Lage verbessern.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    key: 'passEpa',
    short: 'PASS EPA',
    label: 'EPA pro Dropback',
    description: 'EPA im Passspiel: alle Dropbacks, also Pässe, Sacks und Scrambles.',
    kind: 'epa',
    offenseHigherIsBetter: true,
  },
  {
    key: 'passSr',
    short: 'PASS SR %',
    label: 'Success Rate Pass',
    description: 'Success Rate der Dropbacks.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    key: 'rushEpa',
    short: 'RUSH EPA',
    label: 'EPA pro Lauf',
    description: 'EPA im Laufspiel – Scrambles zählen zum Passspiel, Kneels gar nicht.',
    kind: 'epa',
    offenseHigherIsBetter: true,
  },
  {
    key: 'rushSr',
    short: 'RUSH SR %',
    label: 'Success Rate Lauf',
    description: 'Success Rate der Läufe.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    key: 'explosive',
    short: 'EXPL %',
    label: 'Explosive Plays',
    description: 'Anteil der Spielzüge mit mindestens 20 Yards Raumgewinn im Passspiel bzw. 10 Yards im Laufspiel.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    key: 'cpoe',
    short: 'CPOE',
    label: 'CPOE',
    description:
      'Completion Percentage over Expected: um wie viele Prozentpunkte die Quote angekommener Pässe über der erwarteten liegt – erwartet nach Wurftiefe, Feldposition und Spielsituation.',
    kind: 'delta',
    offenseHigherIsBetter: true,
  },
  {
    key: 'rzTd',
    short: 'RZ TD %',
    label: 'Red-Zone-TD-Quote',
    description: 'Von den Drives, die die gegnerische 20-Yard-Linie erreichen: Anteil mit Touchdown.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    key: 'sackRate',
    short: 'SACK %',
    label: 'Sack-Quote',
    description: 'Anteil der Sacks an allen Passversuchen, die Sacks mitgezählt.',
    kind: 'rate',
    offenseHigherIsBetter: false,
  },
  {
    key: 'proe',
    short: 'PROE',
    label: 'Pass Rate over Expected',
    description:
      'Wie viel häufiger (+) oder seltener (−) ein Team passt, als die Situation erwarten lässt – 1. und 2. Down bei einer Siegchance von 20–80 %, ohne die letzten zwei Minuten einer Halbzeit. Eine Tendenz, keine Wertung.',
    kind: 'delta',
    offenseHigherIsBetter: null,
    offenseOnly: true,
  },
]

export function metricsFor(side: AdvancedSide): AdvancedMetric[] {
  return ADVANCED_METRICS.filter((m) => side === 'off' || !m.offenseOnly)
}

/** Richtung für eine Seite: Was bei der Offense gut ist, ist bei der Defense schlecht. */
export function directionFor(metric: AdvancedMetric, side: AdvancedSide): Direction {
  if (metric.offenseHigherIsBetter === null) return null
  return side === 'off' ? metric.offenseHigherIsBetter : !metric.offenseHigherIsBetter
}

/** Formatiert einen Wert; ohne Einheit für Tabellen, deren Spaltenkopf sie schon nennt. */
export function formatAdvanced(metric: AdvancedMetric, value: number | undefined, withUnit = true): string {
  if (value === undefined) return '–'
  switch (metric.kind) {
    case 'epa':
      return formatSignedDecimal(value, 2)
    case 'rate':
      return withUnit ? formatPercent(value * 100, 1) : formatDecimal(value * 100)
    case 'delta':
      return `${formatSignedDecimal(value * 100, 1)}${withUnit ? ' %' : ''}`
  }
}

/** Platz eines Teams in einer Kennzahl (1 = bester bzw. bei Tendenzen der höchste Wert) */
export function advancedRank(
  teams: AdvancedTeamStats[],
  teamId: string,
  metric: AdvancedMetric,
  side: AdvancedSide,
): number | undefined {
  const mine = teams.find((t) => t.teamId === teamId)?.[side][metric.key]
  return rankAmong(
    teams.map((t) => t[side][metric.key]),
    mine,
    directionFor(metric, side),
  )
}

/**
 * Die Werte eines Saisonteils – nur, wenn sie zur angezeigten Saison passen. Kurz vor
 * einer neuen Saison kann die Datei noch die alte enthalten, während ESPN schon die
 * neue zeigt; dann lieber nichts als Werte der falschen Saison.
 */
export function advancedSeason(
  data: AdvancedStats | undefined,
  seasonType: number,
  season: number | undefined,
): AdvancedSeasonStats | undefined {
  if (!data || (season !== undefined && season > 0 && data.season !== season)) return undefined
  return data.seasonTypes.find((s) => s.seasonType === seasonType)
}

/** Welche Spiele enthalten sind: "Regular Season bis Woche 13" bzw. "Playoffs" */
export function advancedAsOf(stats: AdvancedSeasonStats): string {
  return stats.seasonType === 3 ? 'Playoffs' : `Regular Season bis Woche ${stats.throughWeek}`
}
