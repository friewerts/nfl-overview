import { describe, expect, it } from 'vitest'
import {
  formatCompactRange,
  formatRange,
  formatSignedDecimal,
  localizeNumber,
  localizeRank,
  metricHeight,
  metricWeight,
} from './format'
import { gameStatusLabel, periodLabel } from './game'
import type { Game } from '../api/types'

describe('Zahlen & Maße', () => {
  it('lokalisiert ESPN-Zahlen', () => {
    expect(localizeNumber('3542')).toBe('3.542')
    expect(localizeNumber('3,198')).toBe('3.198')
    expect(localizeNumber('104.2')).toBe('104,2')
    expect(localizeNumber('28/43, 315 YDS')).toBe('28/43, 315 YDS')
  })

  it('zeigt Vorzeichen mit festen Nachkommastellen', () => {
    expect(formatSignedDecimal(0.1234)).toBe('+0,12')
    expect(formatSignedDecimal(-0.0456)).toBe('−0,05')
    expect(formatSignedDecimal(-0.004)).toBe('0,00')
    expect(formatSignedDecimal(4.52, 1)).toBe('+4,5')
  })

  it('rechnet Größe und Gewicht metrisch um', () => {
    expect(metricHeight(`6' 2"`)).toBe('1,88 m')
    expect(metricWeight('225 lbs')).toBe('102 kg')
    expect(metricHeight(undefined)).toBeUndefined()
  })

  it('übersetzt Ränge', () => {
    expect(localizeRank('8th')).toBe('8.')
    expect(localizeRank('Tied-7th')).toBe('7. (geteilt)')
    expect(localizeRank('1st')).toBe('1.')
  })
})

describe('Wochenzeiträume', () => {
  // ESPN: Woche 14 = 2026-12-09T08:00Z bis 2026-12-16T07:59Z ("Dec 9-15")
  it('zeigt den Zeitraum wie ESPN (Mi–Di)', () => {
    expect(formatCompactRange('2026-12-09T08:00Z', '2026-12-16T07:59Z')).toBe('9.–15.12.')
    expect(formatRange('2026-12-09T08:00Z', '2026-12-16T07:59Z')).toBe('9.–15. Dez.')
    expect(formatCompactRange('2026-11-25T08:00Z', '2026-12-02T07:59Z')).toBe('25.11.–1.12.')
  })
})

describe('Spielstatus', () => {
  const base = {
    date: '2026-12-13T18:00Z',
    timeValid: true,
    status: { name: 'STATUS_IN_PROGRESS', detail: '', shortDetail: '', period: 3, clock: '7:53', completed: false },
  } satisfies Pick<Game, 'date' | 'timeValid' | 'status'>

  it('zeigt Viertel und Uhr bei laufenden Spielen', () => {
    expect(gameStatusLabel({ ...base, state: 'in' })).toMatchObject({ primary: 'Q3 · 7:53', live: true })
  })
  it('kennt Halbzeit, Viertelende und Overtime', () => {
    expect(gameStatusLabel({ ...base, state: 'in', status: { ...base.status, name: 'STATUS_HALFTIME' } }).primary).toBe('Halbzeit')
    expect(gameStatusLabel({ ...base, state: 'in', status: { ...base.status, name: 'STATUS_END_PERIOD', period: 1 } }).primary).toBe('Ende Q1')
    expect(gameStatusLabel({ ...base, state: 'post', status: { ...base.status, name: 'STATUS_FINAL', period: 5, detail: 'Final/OT' } }).primary).toBe('Final · OT')
    expect(periodLabel(6)).toBe('2OT')
  })
  it('zeigt TBD bei offener Anstoßzeit', () => {
    expect(gameStatusLabel({ ...base, state: 'pre', timeValid: false }).primary).toBe('TBD')
  })
  it('übersetzt Sonderfälle', () => {
    expect(gameStatusLabel({ ...base, state: 'pre', status: { ...base.status, name: 'STATUS_POSTPONED' } }).primary).toBe('Verschoben')
  })
})
