import { useState } from 'react'
import { useElementWidth } from '../hooks/useElementWidth'
import { formatPoints } from '../lib/fantasy'

export interface WeekPoint {
  week: number
  points: number | null
  label?: string
}

const HEIGHT = 180
const PAD = { top: 18, right: 8, bottom: 22, left: 30 }

function niceMax(v: number): number {
  if (v <= 10) return 10
  const step = v <= 30 ? 5 : 10
  return Math.ceil(v / step) * step
}

/**
 * Fantasy-Punkte pro Woche als Säulendiagramm. Eine Serie → eine Farbe, Säulen ≤ 24 px,
 * 4-px-Rundung oben, Durchschnitt als Haarlinie, Höchstwert direkt beschriftet.
 */
export function FantasyChart({ weeks, average, totalWeeks = 18 }: { weeks: WeekPoint[]; average?: number; totalWeeks?: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const byWeek = new Map(weeks.map((w) => [w.week, w]))
  const lastWeek = Math.max(totalWeeks, ...weeks.map((w) => w.week))
  const slots = Array.from({ length: lastWeek }, (_, i) => byWeek.get(i + 1) ?? { week: i + 1, points: null })
  const played = slots.filter((s): s is WeekPoint & { points: number } => s.points !== null)
  if (played.length === 0) return null

  const max = niceMax(Math.max(...played.map((s) => s.points), average ?? 0))
  const min = Math.min(0, ...played.map((s) => s.points))
  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const band = plotW / slots.length
  const barW = Math.min(24, Math.max(4, band - 4))
  const y = (v: number) => PAD.top + ((max - v) / (max - min)) * plotH
  const zeroY = y(0)
  const best = played.reduce((a, b) => (b.points > a.points ? b : a))
  const ticks = [0, max / 2, max]
  const hovered = hover !== null ? slots[hover] : undefined

  return (
    <div ref={ref} className="relative w-full" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Fantasy-Punkte pro Woche. Bestwert ${formatPoints(best.points)} in Woche ${best.week}${average !== undefined ? `, Durchschnitt ${formatPoints(average)}` : ''}.`}
          className="block"
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t) + 3.5} textAnchor="end" className="fill-ink-3 text-[10px] tabular">
                {t}
              </text>
            </g>
          ))}
          {slots.map((s, i) => {
            const cx = PAD.left + band * i + band / 2
            const showLabel = slots.length <= 18 || s.week % 2 === 1
            return (
              <g key={s.week}>
                {s.points !== null && (
                  <path
                    d={barPath(cx - barW / 2, s.points >= 0 ? y(s.points) : zeroY, barW, Math.max(1, Math.abs(y(s.points) - zeroY)), s.points >= 0)}
                    fill="var(--series-1)"
                    opacity={hover === null || hover === i ? 1 : 0.55}
                  />
                )}
                {s.points === null && (
                  <text x={cx} y={zeroY - 4} textAnchor="middle" className="fill-ink-3 text-[10px]">
                    –
                  </text>
                )}
                {showLabel && (
                  <text x={cx} y={HEIGHT - 6} textAnchor="middle" className="fill-ink-3 text-[10px] tabular">
                    {s.week}
                  </text>
                )}
                <rect
                  x={PAD.left + band * i}
                  y={PAD.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={s.points !== null ? 0 : -1}
                  aria-label={s.points !== null ? `Woche ${s.week}: ${formatPoints(s.points)} Punkte` : `Woche ${s.week}: kein Einsatz`}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                />
              </g>
            )
          })}
          {average !== undefined && average > 0 && (
            <g pointerEvents="none">
              <line x1={PAD.left} x2={PAD.left + plotW} y1={y(average)} y2={y(average)} stroke="var(--text-2)" strokeWidth={1} opacity={0.7} />
              <text x={PAD.left + plotW} y={y(average) - 4} textAnchor="end" className="fill-ink-2 text-[10px] font-medium">
                Ø {formatPoints(average)}
              </text>
            </g>
          )}
          {/* Höchstwert direkt beschriften */}
          <text
            x={PAD.left + band * (best.week - 1) + band / 2}
            y={y(best.points) - 5}
            textAnchor="middle"
            className="fill-ink text-[10px] font-semibold tabular"
            pointerEvents="none"
          >
            {formatPoints(best.points)}
          </text>
        </svg>
      )}
      {hovered && hover !== null && width > 0 && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
          style={{ left: Math.min(Math.max(PAD.left + band * hover + band / 2, 60), width - 60) }}
        >
          <div className="font-semibold tabular">{hovered.points !== null ? `${formatPoints(hovered.points)} Pkt` : 'Kein Einsatz'}</div>
          <div className="text-ink-2">
            Woche {hovered.week}
            {hovered.label ? ` · ${hovered.label}` : ''}
          </div>
        </div>
      )}
    </div>
  )
}

/** Säule mit 4-px-Rundung am Datenende, eckig an der Basislinie */
function barPath(x: number, y: number, w: number, h: number, up: boolean): string {
  const r = Math.min(4, w / 2, h)
  if (up) {
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
  }
  return `M${x},${y}V${y + h - r}Q${x},${y + h} ${x + r},${y + h}H${x + w - r}Q${x + w},${y + h} ${x + w},${y + h - r}V${y}Z`
}
