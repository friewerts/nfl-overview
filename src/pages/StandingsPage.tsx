import clsx from 'clsx'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useStandings } from '../api/queries'
import type { ConferenceStandings, StandingsEntry } from '../api/types'
import { TeamLogo } from '../components/TeamLogo'
import { StarIcon } from '../components/icons'
import { ErrorState, PageHeader, ScrollX, SectionTitle, SegmentedControl, Skeleton } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useHistoryState } from '../hooks/useHistoryState'
import { formatSigned } from '../lib/format'
import { useSettings } from '../lib/settings'
import { teamPath } from '../lib/teams'

type View = 'division' | 'conference' | 'playoffs'
type Conf = 'AFC' | 'NFC'

const CLINCH_LABELS: Record<string, string> = {
  e: 'Ausgeschieden',
  x: 'Playoffs sicher',
  y: 'Division sicher',
  z: 'Erste-Runde-Freilos sicher',
  '*': 'Heimvorteil sicher',
}

function Clincher({ entry }: { entry: StandingsEntry }) {
  if (!entry.clincher) return null
  const { code, description } = entry.clincher
  return (
    <span
      className={clsx(
        'ml-1 rounded px-1 text-[10px] font-bold',
        code === 'e' ? 'bg-surface-3 text-ink-3' : 'bg-good-soft text-good',
      )}
      title={description ?? CLINCH_LABELS[code] ?? code}
    >
      {code}
      <span className="sr-only"> – {description ?? CLINCH_LABELS[code]}</span>
    </span>
  )
}

interface Column {
  key: string
  label: string
  title: string
  className?: string
  render: (e: StandingsEntry) => ReactNode
}

const COLUMNS: Column[] = [
  { key: 'w', label: 'W', title: 'Siege', render: (e) => e.wins },
  { key: 'l', label: 'L', title: 'Niederlagen', render: (e) => e.losses },
  { key: 't', label: 'T', title: 'Unentschieden', render: (e) => e.ties },
  { key: 'pct', label: 'PCT', title: 'Siegquote', render: (e) => e.winPctText },
  { key: 'gb', label: 'GB', title: 'Games Behind (Rückstand)', render: (e) => e.gamesBehind },
  { key: 'pf', label: 'PF', title: 'Erzielte Punkte', className: 'hidden @md:table-cell', render: (e) => e.pointsFor },
  { key: 'pa', label: 'PA', title: 'Kassierte Punkte', className: 'hidden @md:table-cell', render: (e) => e.pointsAgainst },
  {
    key: 'diff',
    label: 'DIFF',
    title: 'Punktdifferenz',
    render: (e) => <span className={clsx(e.diff > 0 && 'text-good', e.diff < 0 && 'text-critical')}>{formatSigned(e.diff)}</span>,
  },
  { key: 'strk', label: 'STRK', title: 'Serie', className: 'hidden @lg:table-cell', render: (e) => e.streak },
  { key: 'home', label: 'Heim', title: 'Bilanz zu Hause', className: 'hidden @2xl:table-cell', render: (e) => e.home },
  { key: 'road', label: 'Ausw.', title: 'Bilanz auswärts', className: 'hidden @2xl:table-cell', render: (e) => e.road },
  { key: 'div', label: 'DIV', title: 'Bilanz gegen die Division', className: 'hidden @xl:table-cell', render: (e) => e.division },
  { key: 'conf', label: 'CONF', title: 'Bilanz gegen die Conference', className: 'hidden @3xl:table-cell', render: (e) => e.conference },
]

function StandingsTable({
  title,
  entries,
  showSeed,
  cutoff,
  favoriteTeamId,
  hideGb,
}: {
  title: string
  entries: StandingsEntry[]
  showSeed?: boolean
  cutoff?: number
  favoriteTeamId: string | null
  hideGb?: boolean
}) {
  const columns = hideGb ? COLUMNS.filter((c) => c.key !== 'gb') : COLUMNS
  return (
    <div className="card @container overflow-hidden">
      <ScrollX>
        <table className="w-full text-sm whitespace-nowrap tabular">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b border-line text-[11px] text-ink-3">
              <th scope="col" className="sticky-edge sticky left-0 z-10 bg-surface py-2.5 pl-4 text-left text-xs font-semibold text-ink">
                {title}
              </th>
              {columns.map((c) => (
                <th key={c.key} scope="col" title={c.title} className={clsx('px-2 py-2.5 text-right font-medium', c.className)}>
                  <abbr title={c.title} className="no-underline">
                    {c.label}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((e, i) => {
              const fav = e.team.id === favoriteTeamId
              return (
                <tr
                  key={e.team.id}
                  className={clsx(
                    'border-b border-line last:border-0',
                    fav && 'bg-accent-soft',
                    cutoff !== undefined && i === cutoff - 1 && 'border-b-2 border-b-line-strong',
                  )}
                >
                  <th scope="row" className={clsx('sticky-edge sticky left-0 z-10 py-2 pr-2 pl-4 text-left font-medium', fav ? 'bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]' : 'bg-surface')}>
                    <Link to={teamPath(e.team)} className="flex items-center gap-2.5 hover:underline">
                      {showSeed && <span className="w-4 text-right text-xs text-ink-3">{e.seed ?? '–'}</span>}
                      <TeamLogo team={e.team} size={22} />
                      <span className="whitespace-nowrap">
                        <span className="sm:hidden">{e.team.abbr}</span>
                        <span className="hidden sm:inline">{e.team.shortName}</span>
                      </span>
                      {fav && <StarIcon filled size={12} className="text-warning" aria-label="Lieblingsteam" />}
                      <Clincher entry={e} />
                    </Link>
                  </th>
                  {columns.map((c) => (
                    <td key={c.key} className={clsx('px-2 py-2 text-right text-ink-2', c.key === 'pct' && 'font-semibold text-ink', c.className)}>
                      {c.render(e)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollX>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Playoff-Bild                                                         */
/* ------------------------------------------------------------------ */

function SeedRow({ entry, favoriteTeamId, note }: { entry: StandingsEntry; favoriteTeamId: string | null; note?: string }) {
  return (
    <Link
      to={teamPath(entry.team)}
      className={clsx(
        'tap-row flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-surface-2',
        entry.team.id === favoriteTeamId && 'bg-accent-soft',
      )}
    >
      <span className="w-4 text-right text-xs font-semibold text-ink-3 tabular">{entry.seed}</span>
      <TeamLogo team={entry.team} size={24} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.team.shortName}</span>
      {note && <span className="text-[11px] text-ink-3">{note}</span>}
      <span className="text-xs text-ink-2 tabular">{entry.record}</span>
    </Link>
  )
}

function PlayoffPicture({ conference, favoriteTeamId }: { conference: ConferenceStandings; favoriteTeamId: string | null }) {
  const seeds = conference.bySeed
  const seed = (n: number) => seeds.find((e) => e.seed === n)
  const matchups: [number, number][] = [
    [2, 7],
    [3, 6],
    [4, 5],
  ]
  const top = seed(1)
  const hunt = seeds.filter((e) => e.seed !== null && e.seed >= 8 && e.clincher?.code !== 'e').slice(0, 4)
  return (
    <section className="card p-3">
      <h2 className="px-2.5 pt-1 pb-2 text-base font-semibold">{conference.abbr}</h2>
      {top && (
        <div className="mb-2">
          <div className="px-2.5 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Freilos</div>
          <SeedRow entry={top} favoriteTeamId={favoriteTeamId} note="Bye" />
        </div>
      )}
      <div className="px-2.5 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Wild Card Round</div>
      <div className="mt-1 space-y-2">
        {matchups.map(([a, b]) => {
          const home = seed(a)
          const away = seed(b)
          if (!home || !away) return null
          return (
            <div key={a} className="rounded-xl border border-line">
              <SeedRow entry={away} favoriteTeamId={favoriteTeamId} />
              <div className="mx-3 border-t border-line" />
              <SeedRow entry={home} favoriteTeamId={favoriteTeamId} note="Heim" />
            </div>
          )
        })}
      </div>
      {hunt.length > 0 && (
        <div className="mt-3">
          <div className="px-2.5 text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Noch im Rennen</div>
          {hunt.map((e) => (
            <SeedRow key={e.team.id} entry={e} favoriteTeamId={favoriteTeamId} />
          ))}
        </div>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Seite                                                                */
/* ------------------------------------------------------------------ */

export default function StandingsPage() {
  const { data, error, isPending, refetch } = useStandings()
  const { favoriteTeamId } = useSettings()
  const [view, setView] = useHistoryState<View>('view', 'division')
  const [conf, setConf] = useHistoryState<Conf>('conf', () => {
    const fav = favoriteTeamId && data?.byTeamId[favoriteTeamId]
    return fav ? fav.conferenceAbbr : 'AFC'
  })
  useDocumentTitle('Tabelle')

  const clinchers = new Map<string, string>()
  for (const e of Object.values(data?.byTeamId ?? {})) {
    if (e.clincher) clinchers.set(e.clincher.code, e.clincher.description ?? CLINCH_LABELS[e.clincher.code] ?? e.clincher.code)
  }

  return (
    <div>
      <PageHeader title="Tabelle" subtitle={data ? `Saison ${data.season} · Regular Season` : 'NFL Standings'}>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<View>
            label="Ansicht"
            value={view}
            onChange={setView}
            options={[
              { value: 'division', label: 'Divisionen' },
              { value: 'conference', label: 'Conference' },
              { value: 'playoffs', label: 'Playoffs' },
            ]}
          />
          {view !== 'playoffs' && (
            <SegmentedControl<Conf>
              label="Conference"
              value={conf}
              onChange={setConf}
              className="lg:hidden"
              options={[
                { value: 'AFC', label: 'AFC' },
                { value: 'NFC', label: 'NFC' },
              ]}
            />
          )}
        </div>
      </PageHeader>

      {error && !data && <ErrorState error={error} onRetry={() => void refetch()} />}
      {isPending && (
        <div className="grid gap-4 lg:grid-cols-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-56 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {data && view === 'division' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.conferences.map((c) => (
            <div key={c.abbr} className={clsx('space-y-4', c.abbr !== conf && 'hidden lg:block')}>
              <SectionTitle>{c.name}</SectionTitle>
              {c.divisions.map((d) => (
                <StandingsTable key={d.id} title={d.name} entries={d.entries} favoriteTeamId={favoriteTeamId} />
              ))}
            </div>
          ))}
        </div>
      )}

      {data && view === 'conference' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {data.conferences.map((c) => (
            <div key={c.abbr} className={clsx(c.abbr !== conf && 'hidden lg:block')}>
              <SectionTitle aside="Linie = Playoff-Grenze (Platz 7)">{c.name}</SectionTitle>
              <StandingsTable title={c.abbr} entries={c.bySeed} showSeed cutoff={7} favoriteTeamId={favoriteTeamId} hideGb />
            </div>
          ))}
        </div>
      )}

      {data && view === 'playoffs' && (
        <>
          <p className="mb-4 text-sm text-ink-2">
            Wären die Playoffs heute: Seeds 1–4 sind die Divisionssieger, 5–7 die Wildcards. Der 1. Seed hat ein Freilos.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {data.conferences.map((c) => (
              <PlayoffPicture key={c.abbr} conference={c} favoriteTeamId={favoriteTeamId} />
            ))}
          </div>
        </>
      )}

      {data && clinchers.size > 0 && view !== 'playoffs' && (
        <div className="mt-6 flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-ink-3">
          {[...clinchers.entries()].map(([code, label]) => (
            <span key={code}>
              <b className="font-semibold text-ink-2">{code}</b> – {label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
