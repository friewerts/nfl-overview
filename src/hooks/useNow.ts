import { useSyncExternalStore } from 'react'

interface Clock {
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => number
}

/** Ein Takt pro Intervall – alle Komponenten mit gleichem Intervall teilen sich den Timer. */
function createClock(interval: number): Clock {
  let now = Date.now()
  let timer: ReturnType<typeof setInterval> | undefined
  const listeners = new Set<() => void>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      if (!timer) {
        now = Date.now()
        timer = setInterval(() => {
          now = Date.now()
          for (const l of listeners) l()
        }, interval)
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && timer) {
          clearInterval(timer)
          timer = undefined
        }
      }
    },
    getSnapshot: () => now,
  }
}

const clocks = new Map<number, Clock>()

function clockFor(interval: number): Clock {
  let clock = clocks.get(interval)
  if (!clock) {
    clock = createClock(interval)
    clocks.set(interval, clock)
  }
  return clock
}

/** Aktuelle Zeit, aktualisiert im angegebenen Takt (für "vor 2 Minuten" usw.). */
export function useNow(interval = 30_000): number {
  const clock = clockFor(interval)
  return useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot)
}
