import { useGameAdvancedStats } from '../api/queries'
import type { Game } from '../api/types'
import { gameAdvanced, gameStatsKey } from '../lib/advancedStats'
import { useNow } from './useNow'

/** Bis wie lange nach dem Anpfiff ein fehlendes Spiel als „kommt noch“ gilt */
const PENDING_DAYS = 4

/**
 * Advanced Stats eines Spiels aus den täglich berechneten nflverse-Daten: die Werte pro
 * Spiel, der Schlüssel der Spielerdatei – oder `pending`, solange sie noch kommen
 * (während des Spiels und bis zum nächsten täglichen Build).
 */
export function useGameAdvanced(game: Game) {
  const { data } = useGameAdvancedStats()
  const now = useNow(60_000)
  const stats = gameAdvanced(data, game)
  const recent = now - new Date(game.date).getTime() < PENDING_DAYS * 86_400_000
  return {
    stats,
    /** Schlüssel der Spielerdatei – nur, wenn es Werte zu dem Spiel gibt */
    key: stats ? gameStatsKey(game) : undefined,
    season: data?.season,
    pending: !stats && data !== undefined && data.season === game.season && recent,
  }
}
