/**
 * Katalog der Advanced Stats (nflverse): Bezeichnungen, Erklärungen, Formatierung
 * und Wertung – gemeinsam genutzt von den Team-Rankings und der Team-Seite.
 * Wie die Werte berechnet werden, steht in scripts/lib/advanced-stats.mjs.
 *
 * Zwei Gruppen: Effizienz (EPA, Success Rate & Co. – alles mit Wertung) und
 * Tendenzen (Spielweise: PROE und das FTN-Charting – Quoten ohne Wertung).
 */
import type { AdvancedSeasonStats, AdvancedSideStats, AdvancedStats, AdvancedTeamStats } from '../api/types'
import { formatDecimal, formatPercent, formatSignedDecimal } from './format'
import { rankAmong, type Direction } from './ranking'

export type AdvancedSide = 'off' | 'def'

export type AdvancedGroup = 'efficiency' | 'tendency'

export type AdvancedMetricKey = keyof Pick<
  AdvancedSideStats,
  | 'epa'
  | 'sr'
  | 'passEpa'
  | 'passSr'
  | 'rushEpa'
  | 'rushSr'
  | 'explosive'
  | 'cpoe'
  | 'rzTd'
  | 'sackRate'
  | 'proe'
  | 'paRate'
  | 'paEpa'
  | 'noPaEpa'
  | 'motionRate'
  | 'underCenterRate'
  | 'noHuddleRate'
  | 'screenRate'
  | 'rpoRate'
  | 'blitzRate'
  | 'blitzEpa'
  | 'noBlitzEpa'
  | 'avgRushers'
  | 'boxRate'
>

export interface AdvancedMetric {
  key: AdvancedMetricKey
  group: AdvancedGroup
  /** Spaltenkopf der Rangliste */
  short: string
  /** Bezeichnung auf der Team-Seite und im Glossar */
  label: string
  description: string
  /** epa: Punkte pro Play · rate: Anteil · delta: Abweichung in Prozentpunkten · count: Anzahl im Schnitt */
  kind: 'epa' | 'rate' | 'delta' | 'count'
  /** Wertung aus Sicht der Offense, die Defense ist das Spiegelbild; null = Tendenz ohne Wertung */
  offenseHigherIsBetter: Direction
  /** nur für diese Seite */
  only?: AdvancedSide
  /** aus dem FTN-Charting – gibt es nur, wenn die Datei es enthält */
  ftn?: boolean
}

export const ADVANCED_METRICS: AdvancedMetric[] = [
  {
    group: 'efficiency',
    key: 'epa',
    short: 'EPA/P',
    label: 'EPA pro Play',
    description:
      'Expected Points Added: um wie viele Punkte ein Play die zu erwartenden Punkte im Schnitt verändert – gemessen an Down, Distanz und Feldposition. Der Liga-Schnitt liegt nahe 0.',
    kind: 'epa',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'sr',
    short: 'SR %',
    label: 'Success Rate',
    description: 'Anteil der Plays mit positivem EPA – also der Plays, die die Lage verbessern.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'passEpa',
    short: 'PASS EPA',
    label: 'EPA pro Dropback',
    description: 'EPA im Passspiel: alle Dropbacks, also Pässe, Sacks und Scrambles.',
    kind: 'epa',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'passSr',
    short: 'PASS SR %',
    label: 'Success Rate Pass',
    description: 'Success Rate der Dropbacks.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'rushEpa',
    short: 'RUSH EPA',
    label: 'EPA pro Lauf',
    description: 'EPA im Laufspiel – Scrambles zählen zum Passspiel, Kneels gar nicht.',
    kind: 'epa',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'rushSr',
    short: 'RUSH SR %',
    label: 'Success Rate Lauf',
    description: 'Success Rate der Läufe.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'explosive',
    short: 'EXPL %',
    label: 'Explosive Plays',
    description: 'Anteil der Spielzüge mit mindestens 20 Yards Raumgewinn im Passspiel bzw. 10 Yards im Laufspiel.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'cpoe',
    short: 'CPOE',
    label: 'CPOE',
    description:
      'Completion Percentage over Expected: um wie viele Prozentpunkte die Quote angekommener Pässe über der erwarteten liegt – erwartet nach Wurftiefe, Feldposition und Spielsituation.',
    kind: 'delta',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'rzTd',
    short: 'RZ TD %',
    label: 'Red-Zone-TD-Quote',
    description: 'Von den Drives, die die gegnerische 20-Yard-Linie erreichen: Anteil mit Touchdown.',
    kind: 'rate',
    offenseHigherIsBetter: true,
  },
  {
    group: 'efficiency',
    key: 'sackRate',
    short: 'SACK %',
    label: 'Sack-Quote',
    description: 'Anteil der Sacks an allen Passversuchen, die Sacks mitgezählt.',
    kind: 'rate',
    offenseHigherIsBetter: false,
  },
  {
    group: 'tendency',
    key: 'proe',
    short: 'PROE',
    label: 'Pass Rate over Expected',
    description:
      'Wie viel häufiger (+) oder seltener (−) ein Team passt, als die Situation erwarten lässt – 1. und 2. Down bei einer Siegchance von 20–80 %, ohne die letzten zwei Minuten einer Halbzeit. Eine Tendenz, keine Wertung.',
    kind: 'delta',
    offenseHigherIsBetter: null,
    only: 'off',
  },
  {
    group: 'tendency',
    key: 'paRate',
    short: 'PA %',
    label: 'Play-Action-Quote',
    description: 'Anteil der Dropbacks mit Play Action: Der Quarterback täuscht vor dem Pass eine Übergabe an.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'paEpa',
    short: 'PA EPA',
    label: 'EPA mit Play Action',
    description: 'EPA pro Dropback mit Play Action.',
    kind: 'epa',
    offenseHigherIsBetter: true,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'noPaEpa',
    short: 'NON-PA EPA',
    label: 'EPA ohne Play Action',
    description: 'EPA pro Dropback ohne Play Action – im Vergleich mit dem Wert mit Play Action sieht man, wie viel ein Team aus der Finte holt.',
    kind: 'epa',
    offenseHigherIsBetter: true,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'motionRate',
    short: 'MOTION %',
    label: 'Motion-Quote',
    description: 'Anteil der Plays, bei denen sich vor dem Snap ein Spieler in Bewegung setzt.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'underCenterRate',
    short: 'UC %',
    label: 'Under-Center-Quote',
    description: 'Anteil der Snaps, die der Quarterback direkt unter dem Center annimmt – statt aus Shotgun oder Pistol.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'noHuddleRate',
    short: 'NO-HUDDLE %',
    label: 'No-Huddle-Quote',
    description: 'Anteil der Plays ohne Huddle davor – meist, um das Tempo zu erhöhen.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'screenRate',
    short: 'SCREEN %',
    label: 'Screen-Quote',
    description: 'Anteil der Dropbacks mit Screen-Pass – ein kurzer Pass hinter die Line of Scrimmage, vor dem sich Blocker aufbauen.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'rpoRate',
    short: 'RPO %',
    label: 'RPO-Quote',
    description: 'Anteil der Plays mit Run-Pass-Option: Der Quarterback entscheidet erst nach dem Snap, ob er den Ball übergibt oder wirft.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'off',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'blitzRate',
    short: 'BLITZ %',
    label: 'Blitz-Quote',
    description: 'Anteil der gegnerischen Dropbacks, bei denen die Defense blitzt – also zusätzlich Linebacker oder Defensive Backs auf den Quarterback schickt.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'def',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'blitzEpa',
    short: 'BLITZ EPA',
    label: 'EPA beim Blitz',
    description: 'Zugelassenes EPA pro Dropback, wenn die Defense blitzt.',
    kind: 'epa',
    offenseHigherIsBetter: true,
    only: 'def',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'noBlitzEpa',
    short: 'NON-BLITZ EPA',
    label: 'EPA ohne Blitz',
    description: 'Zugelassenes EPA pro Dropback ohne Blitz.',
    kind: 'epa',
    offenseHigherIsBetter: true,
    only: 'def',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'avgRushers',
    short: 'Ø RUSHER',
    label: 'Pass-Rusher im Schnitt',
    description: 'Wie viele Spieler die Defense im Schnitt auf den Quarterback schickt.',
    kind: 'count',
    offenseHigherIsBetter: null,
    only: 'def',
    ftn: true,
  },
  {
    group: 'tendency',
    key: 'boxRate',
    short: 'BOX 8+ %',
    label: 'Stacked Box',
    description: 'Anteil der gegnerischen Läufe gegen acht oder mehr Verteidiger nahe der Line of Scrimmage (in der „Box“) – ein Zeichen, dass die Defense den Lauf erwartet.',
    kind: 'rate',
    offenseHigherIsBetter: null,
    only: 'def',
    ftn: true,
  },
]

/** Die Kennzahlen einer Gruppe für eine Seite – die aus dem FTN-Charting nur mit `ftn` */
export function metricsFor(side: AdvancedSide, group: AdvancedGroup, { ftn = false } = {}): AdvancedMetric[] {
  return ADVANCED_METRICS.filter((m) => m.group === group && (!m.only || m.only === side) && (ftn || !m.ftn))
}

/** Ob ein Saisonteil Tendenzen aus dem FTN-Charting enthält */
export function hasFtn(stats: AdvancedSeasonStats | undefined): boolean {
  return (stats?.ftnGames ?? 0) > 0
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
    case 'count':
      return formatDecimal(value, 2)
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
