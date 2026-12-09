import { describe, expect, it } from 'vitest'
import { compareValues, rankAmong } from './ranking'

describe('rankAmong', () => {
  const values = [3, 1, undefined, 2, 2]

  it('vergibt Plätze nach Richtung, Gleichstände teilen sich den Platz', () => {
    expect(rankAmong(values, 3, true)).toBe(1)
    expect(rankAmong(values, 2, true)).toBe(2)
    expect(rankAmong(values, 1, true)).toBe(4)
    expect(rankAmong(values, 1, false)).toBe(1)
    expect(rankAmong(values, 2, null)).toBe(2)
  })

  it('gibt fehlenden Werten keinen Rang', () => {
    expect(rankAmong(values, undefined, true)).toBeUndefined()
    expect(rankAmong(values, Number.NaN, true)).toBeUndefined()
  })
})

describe('compareValues', () => {
  // Zeilen-Objekte wie in der Tabelle – Array.sort ruft den Vergleich für sie immer auf
  const rows = [{ v: 2 }, { v: undefined }, { v: 3 }, { v: Number.NaN }, { v: 1 }]
  const sorted = (direction: boolean | null) => [...rows].sort((a, b) => compareValues(direction)(a.v, b.v)).map((r) => r.v)

  it('sortiert den besten Wert nach vorn und fehlende Werte immer ans Ende', () => {
    expect(sorted(true)).toEqual([3, 2, 1, undefined, Number.NaN])
    expect(sorted(false)).toEqual([1, 2, 3, undefined, Number.NaN])
    expect(sorted(null)).toEqual([3, 2, 1, undefined, Number.NaN])
  })
})
