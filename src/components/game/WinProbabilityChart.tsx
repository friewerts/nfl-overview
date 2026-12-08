import { useState, type PointerEvent } from 'react'
import type { TeamInfo, WinProbabilityPoint } from '../../api/types'
import { useElementWidth } from '../../hooks/useElementWidth'
import { TeamLogo } from '../TeamLogo'

const HEIGHT = 168
const PAD = { top: 12, right: 12, bottom: 12, left: 44 }

function pct(v: number) {
  return `${Math.round(v * 100)} %`
}

/**
 * Siegwahrscheinlichkeit im Spielverlauf. Eine Serie (Heimteam), Linie 2 px mit
 * 10-%-Fläche zur 50-%-Linie, Haarlinien-Raster, Fadenkreuz mit Tooltip.
 */
export function WinProbabilityChart({
  points,
  home,
  away,
  live,
}: {
  points: WinProbabilityPoint[]
  home: TeamInfo
  away: TeamInfo
  live: boolean
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  if (points.length < 2) return null

  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = HEIGHT - PAD.top - PAD.bottom
  const x = (i: number) => PAD.left + (i / (points.length - 1)) * plotW
  const y = (p: number) => PAD.top + (1 - p) * plotH
  const midY = y(0.5)

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.homeWinPct).toFixed(1)}`).join('')
  const area = `${line}L${x(points.length - 1).toFixed(1)},${midY}L${x(0).toFixed(1)},${midY}Z`

  const last = points[points.length - 1]!
  const homeLeads = last.homeWinPct >= 0.5
  const leader = homeLeads ? home : away
  const leaderPct = homeLeads ? last.homeWinPct : 1 - last.homeWinPct
  const maxHome = Math.max(...points.map((p) => p.homeWinPct))
  const minHome = Math.min(...points.map((p) => p.homeWinPct))

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const rel = (e.clientX - rect.left) / rect.width
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(rel * (points.length - 1)))))
  }

  const hovered = hover !== null ? points[hover] : undefined
  const summary = `Siegwahrscheinlichkeit: ${live ? 'aktuell' : 'am Ende'} ${leader.displayName} ${pct(leaderPct)}. Höchstwert ${home.abbr} ${pct(maxHome)}, ${away.abbr} ${pct(1 - minHome)}.`

  return (
    <section className="card p-4" aria-label="Siegwahrscheinlichkeit">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">Siegwahrscheinlichkeit</h2>
        <div className="flex items-center gap-2 text-sm">
          <TeamLogo team={leader} size={20} />
          <span className="font-semibold tabular">{pct(leaderPct)}</span>
          <span className="text-ink-3">{live ? 'aktuell' : 'Ende'}</span>
        </div>
      </div>
      <div ref={ref} className="relative w-full" style={{ height: HEIGHT }}>
        {width > 0 && (
          <svg width={width} height={HEIGHT} role="img" aria-label={summary} className="block overflow-visible">
            {/* Raster */}
            {[0, 0.25, 0.75, 1].map((p) => (
              <line key={p} x1={PAD.left} x2={PAD.left + plotW} y1={y(p)} y2={y(p)} stroke="var(--grid)" strokeWidth={1} />
            ))}
            <line x1={PAD.left} x2={PAD.left + plotW} y1={midY} y2={midY} stroke="var(--axis)" strokeWidth={1} />
            {/* Achsenbeschriftung */}
            <text x={PAD.left - 8} y={y(1) + 4} textAnchor="end" className="fill-ink-2 text-[11px] font-semibold">
              {home.abbr}
            </text>
            <text x={PAD.left - 8} y={midY + 4} textAnchor="end" className="fill-ink-3 text-[11px] tabular">
              50 %
            </text>
            <text x={PAD.left - 8} y={y(0) + 4} textAnchor="end" className="fill-ink-2 text-[11px] font-semibold">
              {away.abbr}
            </text>
            {/* Daten */}
            <path d={area} fill="var(--series-1)" opacity={0.1} />
            <path d={line} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <circle
              cx={x(points.length - 1)}
              cy={y(last.homeWinPct)}
              r={4}
              fill="var(--series-1)"
              stroke="var(--surface)"
              strokeWidth={2}
            />
            {/* Fadenkreuz */}
            {hovered && hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--axis)" strokeWidth={1} />
                <circle cx={x(hover)} cy={y(hovered.homeWinPct)} r={4} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
            <rect
              x={PAD.left}
              y={0}
              width={plotW}
              height={HEIGHT}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={() => setHover(null)}
            />
          </svg>
        )}
        {hovered && hover !== null && width > 0 && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 text-xs shadow-md"
            style={{ left: Math.min(Math.max(x(hover), 70), width - 70) }}
          >
            <div className="flex items-center gap-2">
              <span className="font-semibold tabular">{pct(hovered.homeWinPct)}</span>
              <span className="text-ink-2">{home.abbr}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold tabular">{pct(1 - hovered.homeWinPct)}</span>
              <span className="text-ink-2">{away.abbr}</span>
            </div>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-3">Laut ESPN-Modell, pro Spielzug. Oben: {home.shortName} gewinnt, unten: {away.shortName}.</p>
    </section>
  )
}
