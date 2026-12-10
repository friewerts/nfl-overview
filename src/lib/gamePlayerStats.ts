/**
 * Spalten der Spielerwerte auf der Spielseite (Tab „Spieler“, Ansicht „Advanced“):
 * Bezeichnungen, Erklärungen und Formatierung. Wie die Werte berechnet werden, steht
 * in scripts/lib/advanced-stats.mjs.
 */
import type { GamePasser, GamePassRusher, GamePlayerStats, GamePlayerTeam, GameReceiver, GameRusher } from '../api/types'
import { formatDecimal, formatSignedDecimal } from './format'

export type PlayerCategory = 'passing' | 'rushing' | 'receiving' | 'passRush'

type RowOf<C extends PlayerCategory> = GamePlayerTeam[C][number]

export interface PlayerColumn<T> {
  key: string
  /** Spaltenkopf */
  short: string
  /** Ausgeschrieben – Tooltip und Erklärung */
  label: string
  description: string
  // Methoden-Schreibweise: Spalten einer Kategorie passen so auch in Listen aller Kategorien
  format(row: T): string
  /** Nur zeigen, wenn mindestens ein Spieler einen Wert hat (Werte aus Zusatzquellen) */
  has?(row: T): boolean
}

export interface PlayerCategoryInfo<C extends PlayerCategory = PlayerCategory> {
  key: C
  title: string
  note?: string
  columns: PlayerColumn<RowOf<C>>[]
}

const DASH = '–'
const epa = (value: number | undefined) => (value === undefined ? DASH : formatSignedDecimal(value, 2))
const epaTotal = (value: number | undefined) => (value === undefined ? DASH : formatSignedDecimal(value, 1))
/** Anteil in Prozent ohne Einheit – die steht im Spaltenkopf */
const percent = (value: number | undefined) => (value === undefined ? DASH : formatDecimal(value * 100))
/** Dezimalzahl mit typografischem Minus wie bei den EPA-Werten (aDOT kann negativ sein) */
const decimal = (value: number | undefined, digits: 1 | 2 = 1) => (value === undefined ? DASH : formatDecimal(value, digits).replace('-', '−'))
/** Sacks gibt es auch halb */
const sacks = (value: number) => (Number.isInteger(value) ? String(value) : formatDecimal(value))

const EPA_TOTAL = 'EPA aller Plays des Spielers zusammen – wie viele Punkte er im Spiel beigetragen hat.'

const PASSING: PlayerCategoryInfo<'passing'> = {
  key: 'passing',
  title: 'Passing',
  note: 'Scrambles zählen als Dropbacks, nicht als Läufe – wie bei den Team-Werten.',
  columns: [
    { key: 'dropbacks', short: 'DB', label: 'Dropbacks', description: 'Pässe, Sacks und Scrambles.', format: (r: GamePasser) => String(r.dropbacks) },
    {
      key: 'epa',
      short: 'EPA/DB',
      label: 'EPA pro Dropback',
      description:
        'Expected Points Added pro Dropback, gemessen mit der QB-EPA: Fumbelt der Receiver nach dem Catch, kostet das den Quarterback nichts.',
      format: (r: GamePasser) => epa(r.epa),
    },
    { key: 'epaTotal', short: 'EPA', label: 'EPA gesamt', description: EPA_TOTAL, format: (r: GamePasser) => epaTotal(r.epaTotal) },
    { key: 'sr', short: 'SR %', label: 'Success Rate', description: 'Anteil der Dropbacks mit positiver EPA.', format: (r: GamePasser) => percent(r.sr) },
    {
      key: 'cpoe',
      short: 'CPOE',
      label: 'Completion % über Erwartung',
      description: 'Um wie viele Prozentpunkte die Quote angekommener Pässe über der erwarteten liegt – gemessen an Wurfweite, Position und Situation.',
      format: (r: GamePasser) => (r.cpoe === undefined ? DASH : formatSignedDecimal(r.cpoe * 100, 1)),
    },
    {
      key: 'pressureRate',
      short: 'Press. %',
      label: 'Pressure-Quote',
      description: 'Anteil der Dropbacks, bei denen der Quarterback unter Druck geriet (gehetzt, getroffen oder gesackt) – laut Pro Football Reference.',
      format: (r: GamePasser) => percent(r.pressureRate),
      has: (r: GamePasser) => r.pressureRate !== undefined,
    },
    {
      key: 'timeToThrow',
      short: 'TTT s',
      label: 'Time to Throw',
      description: 'Sekunden vom Snap bis zum Wurf laut NFL Next Gen Stats – erst ab 15 Pässen im Spiel.',
      format: (r: GamePasser) => decimal(r.timeToThrow, 2),
      has: (r: GamePasser) => r.timeToThrow !== undefined,
    },
  ],
}

const RUSHING: PlayerCategoryInfo<'rushing'> = {
  key: 'rushing',
  title: 'Laufspiel',
  note: 'Ohne Scrambles und Kneels – bei Quarterbacks stehen deshalb weniger Läufe als im Boxscore.',
  columns: [
    { key: 'rushes', short: 'Läufe', label: 'Läufe', description: 'Designte Läufe, ohne Scrambles und Kneels.', format: (r: GameRusher) => String(r.rushes) },
    { key: 'epa', short: 'EPA/Lauf', label: 'EPA pro Lauf', description: 'Expected Points Added pro Lauf.', format: (r: GameRusher) => epa(r.epa) },
    { key: 'epaTotal', short: 'EPA', label: 'EPA gesamt', description: EPA_TOTAL, format: (r: GameRusher) => epaTotal(r.epaTotal) },
    { key: 'sr', short: 'SR %', label: 'Success Rate', description: 'Anteil der Läufe mit positiver EPA.', format: (r: GameRusher) => percent(r.sr) },
    { key: 'long', short: '10+', label: 'Läufe ab 10 Yards', description: 'Läufe mit mindestens 10 Yards Raumgewinn.', format: (r: GameRusher) => String(r.long) },
  ],
}

const RECEIVING: PlayerCategoryInfo<'receiving'> = {
  key: 'receiving',
  title: 'Passempfang',
  columns: [
    { key: 'targets', short: 'Tgt', label: 'Targets', description: 'Pässe auf den Spieler, angekommen oder nicht.', format: (r: GameReceiver) => String(r.targets) },
    {
      key: 'share',
      short: 'Anteil %',
      label: 'Target-Anteil',
      description: 'Anteil an allen Targets des Teams im Spiel.',
      format: (r: GameReceiver) => percent(r.share),
    },
    {
      key: 'adot',
      short: 'aDOT',
      label: 'Average Depth of Target',
      description: 'Wie weit die Pässe auf den Spieler im Schnitt hinter der Line of Scrimmage ankamen bzw. ankommen sollten (Yards in der Luft).',
      format: (r: GameReceiver) => decimal(r.adot),
    },
    { key: 'yac', short: 'YAC', label: 'Yards after Catch', description: 'Yards nach dem Fang, zusammen.', format: (r: GameReceiver) => String(r.yac) },
    { key: 'epa', short: 'EPA/Tgt', label: 'EPA pro Target', description: 'Expected Points Added pro Target.', format: (r: GameReceiver) => epa(r.epa) },
    { key: 'epaTotal', short: 'EPA', label: 'EPA gesamt', description: EPA_TOTAL, format: (r: GameReceiver) => epaTotal(r.epaTotal) },
    { key: 'sr', short: 'SR %', label: 'Success Rate', description: 'Anteil der Targets mit positiver EPA.', format: (r: GameReceiver) => percent(r.sr) },
  ],
}

const PASS_RUSH: PlayerCategoryInfo<'passRush'> = {
  key: 'passRush',
  title: 'Pass Rush',
  note: 'Laut Pro Football Reference – teilen sich zwei Verteidiger einen Sack, bekommt jeder einen halben.',
  columns: [
    {
      key: 'pressures',
      short: 'Press.',
      label: 'Pressures',
      description: 'Wie oft der Verteidiger den Quarterback unter Druck setzte: Hurries, QB-Hits und Sacks.',
      format: (r: GamePassRusher) => String(r.pressures),
    },
    { key: 'sacks', short: 'Sacks', label: 'Sacks', description: 'Sacks, auch halbe.', format: (r: GamePassRusher) => sacks(r.sacks) },
    {
      key: 'hurries',
      short: 'Hurr.',
      label: 'Hurries',
      description: 'Der Quarterback musste früher werfen oder ausweichen.',
      format: (r: GamePassRusher) => String(r.hurries),
    },
    {
      key: 'hits',
      short: 'Hits',
      label: 'QB-Hits',
      description: 'Der Quarterback wurde beim oder nach dem Wurf getroffen.',
      format: (r: GamePassRusher) => String(r.hits),
    },
  ],
}

export const PLAYER_CATEGORIES = [PASSING, RUSHING, RECEIVING, PASS_RUSH] as const

/**
 * Eine Kategorie eines Spiels zum Anzeigen: die Spalten, zu denen es Werte gibt (für
 * beide Teams gleich), oder `undefined`, wenn kein Spieler darin vorkommt.
 */
export function categoryView<C extends PlayerCategory>(category: PlayerCategoryInfo<C>, stats: GamePlayerStats): PlayerCategoryInfo<C> | undefined {
  const rows: RowOf<C>[] = [...stats.away[category.key], ...stats.home[category.key]]
  if (rows.length === 0) return undefined
  return { ...category, columns: category.columns.filter((c) => !c.has || rows.some((row) => c.has!(row))) }
}
