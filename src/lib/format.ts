/**
 * Formatierung (deutsch, in der Zeitzone des Geräts).
 */
const LOCALE = 'de-DE'

const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })
const shortDayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: '2-digit', month: '2-digit' })
const dateFmt = new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' })
const dayMonthFmt = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
const dayKeyFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })

function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value)
}

/** 19:00 */
export function formatTime(value: string | number | Date): string {
  return timeFmt.format(toDate(value))
}

/** Sonntag, 13. Dezember */
export function formatDay(value: string | number | Date): string {
  return dayFmt.format(toDate(value))
}

/** So., 13.12. */
export function formatShortDay(value: string | number | Date): string {
  return shortDayFmt.format(toDate(value)).replace(/\.$/, '.')
}

/** 13.12.2026 */
export function formatDate(value: string | number | Date): string {
  return dateFmt.format(toDate(value))
}

/** 13. Dez. */
export function formatDayMonth(value: string | number | Date): string {
  return dayMonthFmt.format(toDate(value))
}

/** Lokaler Kalendertag als Schlüssel (YYYY-MM-DD) zum Gruppieren */
export function dayKey(value: string | number | Date): string {
  return dayKeyFmt.format(toDate(value))
}

/** "Heute", "Morgen", "Gestern" oder der Wochentag mit Datum */
export function relativeDayLabel(value: string | number | Date, now = new Date()): string {
  const key = dayKey(value)
  const today = dayKey(now)
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000))
  const yesterday = dayKey(new Date(now.getTime() - 86_400_000))
  const suffix = formatDay(value)
  if (key === today) return `Heute · ${suffix}`
  if (key === tomorrow) return `Morgen · ${suffix}`
  if (key === yesterday) return `Gestern · ${suffix}`
  return suffix
}

/**
 * Zeitraum einer Spielwoche wie bei ESPN (Mittwoch bis Dienstag), z. B. "9.–15. Dez.".
 * NFL-Wochen sind in US-Ostküstenzeit definiert → Datum dort bestimmen, damit die
 * Anzeige in jeder Zeitzone gleich ist. Das Enddatum der API ist exklusiv
 * (Mittwoch 07:59 UTC) → einen Tag abziehen.
 */
const ET = 'America/New_York'
const etPartsFmt = new Intl.DateTimeFormat('en-US', { timeZone: ET, day: 'numeric', month: 'numeric' })
const etDayMonthFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: ET, day: 'numeric', month: 'short' })

function etDate(d: Date): { day: number; month: number } {
  const parts = etPartsFmt.formatToParts(d)
  return {
    day: Number(parts.find((p) => p.type === 'day')?.value),
    month: Number(parts.find((p) => p.type === 'month')?.value),
  }
}

function weekBounds(start: string, end: string): [Date, Date] {
  return [toDate(start), new Date(toDate(end).getTime() - 86_400_000)]
}

export function formatRange(start: string, end: string): string {
  if (!start || !end) return ''
  const [s, e] = weekBounds(start, end)
  const sd = etDate(s)
  const ed = etDate(e)
  if (sd.month === ed.month) return `${sd.day}.–${etDayMonthFmt.format(e)}`
  return `${etDayMonthFmt.format(s)} – ${etDayMonthFmt.format(e)}`
}

/** Kompakt für die Wochenauswahl: "9.–15.12." bzw. "25.11.–1.12." */
export function formatCompactRange(start: string, end: string): string {
  if (!start || !end) return ''
  const [s, e] = weekBounds(start, end)
  const sd = etDate(s)
  const ed = etDate(e)
  if (sd.month === ed.month) return `${sd.day}.–${ed.day}.${ed.month}.`
  return `${sd.day}.${sd.month}.–${ed.day}.${ed.month}.`
}

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' })

/** "vor 5 Minuten", "gestern" … */
export function formatRelative(value: string | number | Date, now = Date.now()): string {
  const diff = toDate(value).getTime() - now
  const abs = Math.abs(diff)
  if (abs < 45_000) return 'gerade eben'
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), 'minute')
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), 'hour')
  if (abs < 7 * 86_400_000) return rtf.format(Math.round(diff / 86_400_000), 'day')
  return formatDate(value)
}

const numberFmt = new Intl.NumberFormat(LOCALE)
const decimalFmt = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const twoDecimalFmt = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatNumber(value: number): string {
  return numberFmt.format(value)
}

export function formatDecimal(value: number, digits: 1 | 2 = 1): string {
  return (digits === 2 ? twoDecimalFmt : decimalFmt).format(value)
}

export function formatSigned(value: number): string {
  if (value > 0) return `+${numberFmt.format(value)}`
  if (value < 0) return `−${numberFmt.format(Math.abs(value))}`
  return '0'
}

/** +0,12 / −0,05 / 0,00 – feste Nachkommastellen, typografisches Minus */
export function formatSignedDecimal(value: number, digits = 2): string {
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  const text = Math.abs(rounded).toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  if (rounded > 0) return `+${text}`
  if (rounded < 0) return `−${text}`
  return text
}

export function formatPercent(value: number, digits = 0): string {
  return `${value.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits })} %`
}

/** 1 → "1.", für Platzierungen */
export function ordinal(n: number): string {
  return `${n}.`
}

/** ESPN-Zahlen ("3542", "3,198", "104.2") ins deutsche Format bringen; Text bleibt unverändert. */
export function localizeNumber(text: string): string {
  const plain = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replace(/,/g, '') : text
  if (!/^-?\d+(\.\d+)?$/.test(plain)) return text
  const decimals = plain.includes('.') ? plain.split('.')[1]!.length : 0
  return Number(plain).toLocaleString(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

/** "6' 2\"" → "1,88 m" */
export function metricHeight(display: string | undefined): string | undefined {
  if (!display) return undefined
  const m = /(\d+)'\s*(\d+)?/.exec(display)
  if (!m) return display
  const cm = Math.round((Number(m[1]) * 12 + Number(m[2] ?? 0)) * 2.54)
  return `${(cm / 100).toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`
}

/** "225 lbs" → "102 kg" */
export function metricWeight(display: string | undefined): string | undefined {
  if (!display) return undefined
  const m = /(\d+)\s*lbs?/i.exec(display)
  return m ? `${Math.round(Number(m[1]) * 0.4536)} kg` : display
}

/** ESPN-Ränge: "8th" → "8.", "Tied-7th" → "7. (geteilt)" */
export function localizeRank(text: string | undefined): string | undefined {
  if (!text) return undefined
  const m = /(tied-)?(\d+)(st|nd|rd|th)/i.exec(text)
  if (!m) return text
  return `${m[2]}.${m[1] ? ' (geteilt)' : ''}`
}
