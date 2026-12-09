/**
 * Ränge und Sortierung für Team-Kennzahlen.
 *
 * Richtung: `true` = höher ist besser, `false` = niedriger ist besser,
 * `null` = Tendenz ohne Wertung (wird absteigend sortiert, Platz 1 = höchster Wert).
 * Fehlende Werte haben keinen Rang und stehen beim Sortieren immer am Ende.
 */
export type Direction = boolean | null

function missing(value: number | undefined): value is undefined {
  return value === undefined || Number.isNaN(value)
}

/** Platz eines Werts unter allen Werten; Gleichstände teilen sich den besseren Platz. */
export function rankAmong(values: (number | undefined)[], value: number | undefined, higherIsBetter: Direction): number | undefined {
  if (missing(value)) return undefined
  const ascending = higherIsBetter === false
  return values.filter((v) => !missing(v) && (ascending ? v < value : v > value)).length + 1
}

/** Vergleichsfunktion für Array.sort: bester Wert zuerst, fehlende Werte zuletzt. */
export function compareValues(higherIsBetter: Direction) {
  const ascending = higherIsBetter === false
  return (a: number | undefined, b: number | undefined): number => {
    if (missing(a) || missing(b)) return Number(missing(a)) - Number(missing(b))
    return ascending ? a - b : b - a
  }
}
