import clsx from 'clsx'
import { useState } from 'react'
import { espnImage } from '../api/espn'
import { useResolvedTheme } from '../lib/settings'

interface LogoTeam {
  abbr: string
  displayName?: string
  color?: string
  logo?: string
  logoDark?: string
}

/**
 * Team-Logo über den ESPN-Bild-Resizer (2× für Retina), mit dunkler Variante im
 * Dark Mode und einem farbigen Kürzel als Fallback.
 */
export function TeamLogo({ team, size = 28, className }: { team: LogoTeam; size?: number; className?: string }) {
  const theme = useResolvedTheme()
  const [failed, setFailed] = useState(false)
  const source = theme === 'dark' ? (team.logoDark ?? team.logo) : team.logo
  const px = Math.round(size * 2)

  if (!source || failed) {
    return (
      <span
        className={clsx('inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white', className)}
        style={{ width: size, height: size, backgroundColor: team.color ?? '#6b7280', fontSize: Math.max(8, size * 0.32) }}
        aria-label={team.displayName ?? team.abbr}
        role="img"
      >
        {team.abbr}
      </span>
    )
  }

  return (
    <img
      src={espnImage(source, px)}
      alt={team.displayName ?? team.abbr}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      crossOrigin="anonymous"
      onError={() => setFailed(true)}
      className={clsx('shrink-0 object-contain', className)}
      style={{ width: size, height: size }}
    />
  )
}

/** Spielerfoto (ESPN oder Sleeper) mit Initialen als Fallback */
export function Headshot({
  src,
  name,
  size = 40,
  className,
  espn = true,
}: {
  src?: string
  name: string
  size?: number
  className?: string
  /** ESPN-Fotos werden über den Resizer verkleinert */
  espn?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
  if (!src || failed) {
    return (
      <span
        className={clsx('inline-flex shrink-0 items-center justify-center rounded-full bg-surface-3 font-semibold text-ink-2', className)}
        style={{ width: size, height: size, fontSize: size * 0.36 }}
        aria-hidden="true"
      >
        {initials}
      </span>
    )
  }
  // ESPN-Headshots haben das Seitenverhältnis ~1,37:1 → mittig zuschneiden
  const url = espn ? espnImage(src, Math.round(size * 2.74), Math.round(size * 2)) : src
  return (
    <img
      src={url}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      crossOrigin="anonymous"
      onError={() => setFailed(true)}
      className={clsx('shrink-0 rounded-full bg-surface-3 object-cover object-top', className)}
      style={{ width: size, height: size }}
    />
  )
}
