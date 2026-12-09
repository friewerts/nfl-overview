import { useCallback, useState } from 'react'
import { useLocation } from 'react-router'

type Value = string | number | boolean

const STORAGE_KEY = 'nfl-overview-view-state'
const MAX_ENTRIES = 200

function read(): Record<string, Value> {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Value>) : {}
  } catch {
    return {}
  }
}

function write(id: string, value: Value) {
  const all = read()
  // Neu einsortieren, damit die ältesten Einträge vorne stehen und zuerst wegfallen
  delete all[id]
  all[id] = value
  const ids = Object.keys(all)
  for (const old of ids.slice(0, Math.max(0, ids.length - MAX_ENTRIES))) delete all[old]
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Speicher voll oder gesperrt – dann eben ohne Wiederherstellung
  }
}

/**
 * Wie `useState`, aber am History-Eintrag gemerkt: Wer zu einer Seite zurückkehrt (Zurück-Button,
 * Wischgeste), findet sie so vor, wie er sie verlassen hat – gewählter Tab, Ansicht, Sortierung –
 * wie in einer nativen App. Die Scroll-Position passt dann auch wieder zum Inhalt.
 */
export function useHistoryState<T extends Value>(name: string, initial: T | (() => T)) {
  const { key } = useLocation()
  const id = `${key}:${name}`
  const [value, setValue] = useState<T>(() => {
    const fallback = typeof initial === 'function' ? initial() : initial
    const stored = read()[id]
    return typeof stored === typeof fallback ? (stored as T) : fallback
  })
  const update = useCallback(
    (next: T) => {
      setValue(next)
      write(id, next)
    },
    [id],
  )
  return [value, update] as const
}
