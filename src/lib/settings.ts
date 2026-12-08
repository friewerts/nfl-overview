/**
 * Lokale Einstellungen (localStorage) als kleiner externer Store für useSyncExternalStore.
 */
import { useSyncExternalStore } from 'react'
import type { ScoringFormat } from '../api/sleeper'

export type ThemePreference = 'system' | 'light' | 'dark'

export interface Settings {
  theme: ThemePreference
  favoriteTeamId: string | null
  scoring: ScoringFormat
}

const STORAGE_KEY = 'nfl:settings'
/** Separater Schlüssel, den das Inline-Skript in index.html vor dem ersten Paint liest */
const THEME_KEY = 'nfl:theme'

const DEFAULTS: Settings = { theme: 'system', favoriteTeamId: null, scoring: 'ppr' }

function load(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      theme: parsed.theme === 'light' || parsed.theme === 'dark' ? parsed.theme : 'system',
      favoriteTeamId: typeof parsed.favoriteTeamId === 'string' ? parsed.favoriteTeamId : null,
      scoring: parsed.scoring === 'half_ppr' || parsed.scoring === 'std' ? parsed.scoring : 'ppr',
    }
  } catch {
    return DEFAULTS
  }
}

let current: Settings = typeof localStorage === 'undefined' ? DEFAULTS : load()
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
    localStorage.setItem(THEME_KEY, current.theme)
  } catch {
    // Privater Modus o. Ä. – Einstellungen gelten dann nur für diese Sitzung
  }
  emit()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      current = load()
      emit()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function getSettings(): Settings {
  return current
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULTS)
}

/* ------------------------------------------------------------------ */
/* Theme                                                                */
/* ------------------------------------------------------------------ */

const darkQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : undefined

function subscribeSystemTheme(listener: () => void) {
  darkQuery?.addEventListener('change', listener)
  return () => darkQuery?.removeEventListener('change', listener)
}

export function useSystemPrefersDark(): boolean {
  return useSyncExternalStore(subscribeSystemTheme, () => darkQuery?.matches ?? true, () => true)
}

/** Aufgelöstes Theme ("light" | "dark") unter Berücksichtigung der Systemeinstellung */
export function useResolvedTheme(): 'light' | 'dark' {
  const { theme } = useSettings()
  const systemDark = useSystemPrefersDark()
  if (theme === 'system') return systemDark ? 'dark' : 'light'
  return theme
}

export function applyTheme(resolved: 'light' | 'dark') {
  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  const color = resolved === 'dark' ? '#0b0d12' : '#f3f4f7'
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color))
}
