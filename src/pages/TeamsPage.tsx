import clsx from 'clsx'
import { Link } from 'react-router'
import { useStandings } from '../api/queries'
import { StarIcon } from '../components/icons'
import { TeamLogo } from '../components/TeamLogo'
import { PageHeader, SectionTitle } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useSettings } from '../lib/settings'
import { CONFERENCES, DIVISIONS, teamPath, teamsInDivision } from '../lib/teams'

export default function TeamsPage() {
  const { data: standings } = useStandings()
  const { favoriteTeamId } = useSettings()
  useDocumentTitle('Teams')

  return (
    <div>
      <PageHeader title="Teams" subtitle="Alle 32 Teams nach Divisionen" />
      <div className="grid gap-8 lg:grid-cols-2">
        {CONFERENCES.map((conf) => (
          <div key={conf} className="space-y-5">
            {DIVISIONS.map((div) => {
              const teams = teamsInDivision(conf, div)
                .map((t) => ({ team: t, entry: standings?.byTeamId[t.id] }))
                .sort((a, b) => (a.entry?.divisionRank ?? 9) - (b.entry?.divisionRank ?? 9) || a.team.name.localeCompare(b.team.name))
              return (
                <section key={div}>
                  <SectionTitle>
                    {conf} {div}
                  </SectionTitle>
                  <div className="grid grid-cols-2 gap-2.5">
                    {teams.map(({ team, entry }) => (
                      <Link
                        key={team.id}
                        to={teamPath(team)}
                        className={clsx(
                          'card group relative flex items-center gap-3 overflow-hidden p-3 transition-colors hover:border-line-strong',
                          team.id === favoriteTeamId && 'ring-1 ring-accent/50',
                        )}
                      >
                        <span className="absolute inset-y-0 left-0 w-1" style={{ background: team.color }} aria-hidden="true" />
                        <TeamLogo team={team} size={40} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1 text-[11px] text-ink-3">
                            <span className="truncate">{team.location}</span>
                            {team.id === favoriteTeamId && <StarIcon filled size={11} className="shrink-0 text-warning" />}
                          </div>
                          <div className="truncate font-semibold">{team.name}</div>
                          {entry && (
                            <div className="text-xs text-ink-2 tabular">
                              {entry.record}
                              <span className="text-ink-3"> · {entry.divisionRank}. Platz</span>
                            </div>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
