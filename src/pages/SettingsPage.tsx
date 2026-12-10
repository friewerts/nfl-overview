import { useQueryClient } from '@tanstack/react-query'
import { del } from 'idb-keyval'
import { useState } from 'react'
import { DownloadIcon } from '../components/icons'
import { TeamLogo } from '../components/TeamLogo'
import { Card, PageHeader, SegmentedControl, SectionTitle } from '../components/ui'
import { useDocumentTitle } from '../hooks/useDocumentTitle'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { SCORING_LABELS } from '../lib/fantasy'
import { isIOS, isStandalone } from '../lib/platform'
import { updateSettings, useSettings, type ThemePreference } from '../lib/settings'
import { CONFERENCES, DIVISIONS, teamById, teamsInDivision } from '../lib/teams'
import type { ScoringFormat } from '../api/sleeper'

export default function SettingsPage() {
  const settings = useSettings()
  const queryClient = useQueryClient()
  const { available, install } = useInstallPrompt()
  const [cleared, setCleared] = useState(false)
  const favorite = teamById(settings.favoriteTeamId)
  useDocumentTitle('Einstellungen')

  const clearCache = async () => {
    queryClient.clear()
    await del('nfl-overview-query-cache')
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.includes('images')).map((k) => caches.delete(k)))
    }
    setCleared(true)
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Einstellungen" />

      <section>
        <SectionTitle>Lieblingsteam</SectionTitle>
        <Card className="p-4">
          <p className="mb-3 text-sm text-ink-2">
            Dein Team wird in Spielplan, Tabellen und Statistiken hervorgehoben und erscheint auf der Startseite ganz oben.
          </p>
          <div className="flex items-center gap-3">
            {favorite && <TeamLogo team={favorite} size={36} />}
            <label className="flex-1">
              <span className="sr-only">Lieblingsteam wählen</span>
              <select
                value={settings.favoriteTeamId ?? ''}
                onChange={(e) => updateSettings({ favoriteTeamId: e.target.value || null })}
                className="w-full rounded-xl border border-line bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-accent"
              >
                <option value="">Kein Lieblingsteam</option>
                {CONFERENCES.map((conf) =>
                  DIVISIONS.map((div) => (
                    <optgroup key={`${conf}-${div}`} label={`${conf} ${div}`}>
                      {teamsInDivision(conf, div).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.displayName}
                        </option>
                      ))}
                    </optgroup>
                  )),
                )}
              </select>
            </label>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle>Darstellung</SectionTitle>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm">Farbschema</span>
          <SegmentedControl<ThemePreference>
            label="Farbschema"
            value={settings.theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Hell' },
              { value: 'dark', label: 'Dunkel' },
            ]}
          />
        </Card>
      </section>

      <section>
        <SectionTitle>Fantasy</SectionTitle>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm">Punkte-Wertung</span>
          <SegmentedControl<ScoringFormat>
            label="Punkte-Wertung"
            value={settings.scoring}
            onChange={(scoring) => updateSettings({ scoring })}
            options={(Object.keys(SCORING_LABELS) as ScoringFormat[]).map((k) => ({ value: k, label: SCORING_LABELS[k] }))}
          />
        </Card>
      </section>

      <section>
        <SectionTitle>App</SectionTitle>
        <Card className="divide-y divide-line">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium">Als App installieren</p>
              <p className="text-xs text-ink-2">
                {isStandalone()
                  ? 'Läuft bereits als installierte App.'
                  : isIOS()
                    ? 'In Safari: Teilen-Symbol → „Zum Home-Bildschirm“.'
                    : available
                      ? 'Startet im Vollbild und funktioniert auch offline.'
                      : 'Über das Browser-Menü („App installieren“ bzw. „Zum Startbildschirm“).'}
              </p>
            </div>
            {available && !isStandalone() && (
              <button
                type="button"
                onClick={() => void install()}
                className="tap inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                <DownloadIcon size={16} /> Installieren
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium">Zwischenspeicher leeren</p>
              <p className="text-xs text-ink-2">Löscht gespeicherte Daten und Bilder. Einstellungen bleiben erhalten.</p>
            </div>
            <button
              type="button"
              onClick={() => void clearCache()}
              className="tap rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-surface-2"
            >
              {cleared ? 'Geleert ✓' : 'Leeren'}
            </button>
          </div>
        </Card>
      </section>

      <section>
        <SectionTitle>Über</SectionTitle>
        <Card className="space-y-2 p-4 text-sm text-ink-2">
          <p>
            <b className="text-ink">NFL Overview</b> · Version {__APP_VERSION__}
          </p>
          <p>
            Daten von den öffentlichen (inoffiziellen) Schnittstellen von <b>ESPN</b> (Spiele, Tabellen, Statistiken, Kader, News)
            und <b>Sleeper</b> (Fantasy-Punkte, Rankings, Trends). EPA, Success Rate &amp; Co. entstehen täglich aus den Play-by-Play-Daten
            von <b>nflverse</b> (CC BY 4.0), Tendenzen wie Play Action und Blitz aus dem Charting von <b>FTN Data via nflverse</b> (CC BY-SA
            4.0), Pressures von <b>Pro Football Reference</b> und Time to Throw aus den <b>NFL Next Gen Stats</b>, beides via nflverse. Alle
            Zeiten in deiner lokalen Zeitzone.
          </p>
          <p className="text-xs text-ink-3">
            Kein offizielles Angebot der NFL, von ESPN, Sleeper, nflverse, FTN oder Pro Football Reference. Team-Namen und Logos sind
            Marken ihrer jeweiligen Inhaber.
          </p>
        </Card>
      </section>
    </div>
  )
}
