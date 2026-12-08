import type { FantasyPosition, ScoringFormat } from '../api/sleeper'
import { formatDecimal } from './format'

export const SCORING_LABELS: Record<ScoringFormat, string> = {
  ppr: 'PPR',
  half_ppr: 'Half-PPR',
  std: 'Standard',
}

export const POSITION_LABELS: Record<FantasyPosition, string> = {
  QB: 'Quarterbacks',
  RB: 'Running Backs',
  WR: 'Wide Receiver',
  TE: 'Tight Ends',
  K: 'Kicker',
  DEF: 'Defense/ST',
}

function n(stats: Record<string, number>, key: string): number {
  return stats[key] ?? 0
}

/** Kompakte Stat-Zeile je Position, z. B. "23/31 · 285 Yds · 2 TD · 1 INT" */
export function fantasyStatLine(position: string | undefined, stats: Record<string, number>): string {
  const parts: string[] = []
  switch (position) {
    case 'QB': {
      parts.push(`${n(stats, 'pass_cmp')}/${n(stats, 'pass_att')}`, `${n(stats, 'pass_yd')} Yds`, `${n(stats, 'pass_td')} TD`)
      if (n(stats, 'pass_int')) parts.push(`${n(stats, 'pass_int')} INT`)
      if (n(stats, 'rush_yd') || n(stats, 'rush_td')) parts.push(`Lauf ${n(stats, 'rush_yd')} Yds${n(stats, 'rush_td') ? `, ${n(stats, 'rush_td')} TD` : ''}`)
      break
    }
    case 'RB': {
      parts.push(`${n(stats, 'rush_att')} Car`, `${n(stats, 'rush_yd')} Yds`)
      if (n(stats, 'rush_td')) parts.push(`${n(stats, 'rush_td')} TD`)
      if (n(stats, 'rec')) parts.push(`${n(stats, 'rec')} Rec, ${n(stats, 'rec_yd')} Yds${n(stats, 'rec_td') ? `, ${n(stats, 'rec_td')} TD` : ''}`)
      break
    }
    case 'WR':
    case 'TE': {
      parts.push(`${n(stats, 'rec')}/${n(stats, 'rec_tgt')} Rec`, `${n(stats, 'rec_yd')} Yds`)
      if (n(stats, 'rec_td')) parts.push(`${n(stats, 'rec_td')} TD`)
      break
    }
    case 'K': {
      parts.push(`${n(stats, 'fgm')}/${n(stats, 'fga')} FG`, `${n(stats, 'xpm')}/${n(stats, 'xpa')} XP`)
      if (n(stats, 'fgm_lng')) parts.push(`Long ${n(stats, 'fgm_lng')}`)
      break
    }
    case 'DEF': {
      parts.push(`${n(stats, 'sack')} Sacks`, `${n(stats, 'int')} INT`)
      if (n(stats, 'fum_rec')) parts.push(`${n(stats, 'fum_rec')} FR`)
      if (n(stats, 'def_td') || n(stats, 'def_st_td')) parts.push(`${n(stats, 'def_td') + n(stats, 'def_st_td')} TD`)
      if (stats.pts_allow !== undefined) parts.push(`${n(stats, 'pts_allow')} PA`)
      break
    }
  }
  return parts.join(' · ')
}

export function formatPoints(value: number): string {
  return formatDecimal(value, 1)
}

/** Snap-Anteil in Prozent (nur Offense) */
export function snapShare(stats: Record<string, number>): number | undefined {
  const own = stats.off_snp
  const team = stats.tm_off_snp
  if (!own || !team) return undefined
  return Math.round((own / team) * 100)
}
