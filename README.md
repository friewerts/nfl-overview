# NFL Overview

Progressive Web App mit aktuellen NFL-Daten in einer modernen, übersichtlichen Oberfläche –
Live-Scores, Spielplan, Tabellen, Statistiken, Teams, Fantasy und News.
Läuft als statische Seite auf GitHub Pages unter **[nfl.fredie.io](https://nfl.fredie.io)**.

## Funktionen

- **Spiele** – Spielwoche für Spielwoche (Preseason, Regular Season, Playoffs), Live-Scores mit
  Viertel/Uhr, Ballbesitz und Red Zone, Anstoßzeiten in deiner Zeitzone, TV und Quoten, spielfreie Teams.
  Während laufender Spiele aktualisiert sich alles automatisch (alle 15 s, nur bei sichtbarem Tab).
- **Spieldetails** – Linescore, Live-Situation mit Spielfeld-Grafik, Siegwahrscheinlichkeit im Verlauf,
  Scoring-Summary, Top-Spieler, Team-Statistiken im Vergleich (ab dem Tag nach dem Spiel auch EPA,
  Success Rate, Pressures und Tendenzen), kompletter Boxscore (umschaltbar auf Advanced Stats pro
  Spieler), Drives,
  Fantasy-Top-Performer, vor dem Spiel Quote, Wetter und Verletzungsliste.
- **Tabelle** – Divisionen, Conference-Ranking mit Playoff-Linie und Playoff-Bild
  („Wären die Playoffs heute“) inkl. Clinch-Markierungen.
- **Statistiken** – Spieler-Leader in 16 Kategorien und sortierbare Team-Rankings (Offense/Defense),
  wahlweise mit Basiswerten, Advanced Stats (EPA pro Play, Success Rate gesamt/Pass/Lauf, Explosive Plays,
  CPOE, Red-Zone-TD-Quote, Sack-Quote, Pressure-Quote, Sacks pro Pressure) oder Tendenzen: Pass Rate over
  Expected, Time to Throw, Play Action (mit EPA mit/ohne), Motion, Under Center, No Huddle, Screens und RPOs
  der Offense, Blitz-Quote (mit EPA mit/ohne), Pass-Rusher und Stacked Box der Defense – mit Glossar.
- **Fantasy** (via Sleeper, erreichbar über Statistiken) – Rankings je Position (QB/RB/WR/TE/K/DEF) für Saison oder einzelne Woche,
  PPR/Half-PPR/Standard, Snap-Anteile, Targets, Waiver-Trends der letzten 24 h und
  Spielerseiten mit Punkte-Verlauf pro Woche, Verletzungsstatus und Depth Chart.
- **Teams** – alle 32 Teams mit Spielplan/Ergebnissen, Kader (mit Verletzungsstatus), Team-Statistiken
  mit Liga-Rang (inkl. Effizienz und Tendenzen von Offense und Defense) und Team-News.
- **Spieler** – Profil, Saisonwerte mit NFL-Rang, Gamelog und (falls zuordenbar) Fantasy-Bilanz.
- **News** – aktuelle Meldungen von ESPN.
- **Lieblingsteam** – wird überall hervorgehoben und erscheint auf der Startseite oben.
- **PWA** – installierbar (Android, iOS, Desktop), Hell/Dunkel/System, offline nutzbar mit den zuletzt
  geladenen Daten, Hinweis bei neuen Versionen.
- **Wie eine native App** – Detailseiten schieben sich von rechts herein und beim Zurückgehen wieder
  hinaus (View Transitions, auch bei Browser-Zurück), Tab-Wechsel blenden über. Navigationsleiste mit
  Zurück-Button und Titel, der beim Scrollen einblendet; Tab-Leiste mit gleitendem Indikator (aktiven
  Tab erneut antippen → nach oben bzw. zurück zur Startseite des Tabs). Pull-to-Refresh, in der
  installierten iPhone-App Wischen vom linken Rand für „Zurück“, Touch-Feedback auf Karten und Zeilen.
  Zurück auf einer Seite sind Tab, Ansicht und Scroll-Position wie verlassen.
  Bei „Bewegung reduzieren“ entfallen die Animationen.

## Datenquellen

Kein eigenes Backend – der Browser fragt öffentliche Schnittstellen direkt ab, nur die Advanced Stats
entstehen beim Deployment:

| Daten | Quelle |
| --- | --- |
| Spiele, Live-Daten, Tabellen, Statistiken, Kader, Spieler, News | ESPN (`site.api.espn.com`, `site.web.api.espn.com`) |
| Fantasy-Punkte, Rankings, Spieler-Gamelogs, Waiver-Trends | Sleeper (`api.sleeper.app`) |
| Team-Stammdaten (Namen, Farben, Logos, Divisionen) | einmalig von ESPN, eingebettet in `src/data/teams.json` |
| Advanced Stats (EPA, Success Rate & Co.) | Play-by-Play-Daten von [nflverse](https://github.com/nflverse/nflverse-data) (EPA-Modell von nflfastR, Lizenz CC BY 4.0), beim Deployment zu `/data/advanced-stats.json` (Saison), `/data/game-stats.json` (pro Spiel) und `/data/games/<Saison>/<Spiel>.json` (pro Spieler) verdichtet; Namen und ESPN-IDs der Spieler aus den nflverse-Rostern |
| Tendenzen (Play Action, Motion, Blitz & Co.) | FTN-Charting – „[FTN Data](https://ftndata.com) via nflverse“, Lizenz CC BY-SA 4.0 –, beim Deployment mit den Play-by-Play-Daten verknüpft. Die daraus berechneten Tendenzen stehen ebenfalls unter CC BY-SA 4.0. |
| Pressures (Pressure-Quote, Sacks pro Pressure, Pass-Rusher) | Passing- und Defense-Statistiken pro Spiel von [Pro Football Reference](https://www.pro-football-reference.com) via nflverse (`pfr_advstats`) |
| Time to Throw | [NFL Next Gen Stats](https://nextgenstats.nfl.com) via nflverse (`nextgen_stats`) |

Die APIs von ESPN und Sleeper sind **inoffiziell** und nicht bzw. nur teilweise dokumentiert. Sie können sich
ohne Ankündigung ändern. Zwei Eigenheiten, auf die der Code Rücksicht nimmt:

- ESPN beantwortet CORS-Preflights (`OPTIONS`) mit 403. Requests sind deshalb bewusst „simple“
  (GET ohne eigene Header). Der Endpunkt `/teams` liefert gar keine CORS-Header – daher die
  eingebetteten Team-Stammdaten (`npm run update:teams` aktualisiert sie).
- Sleeper nutzt für Washington `WAS`, ESPN `WSH` – wird an der Grenze übersetzt.
  nflverse ebenso, dazu `LA` statt `LAR` für die Rams.

### Advanced Stats

Die Play-by-Play-Daten von nflverse sind zu groß für den Browser (bis zu 20 MB pro Saison, gepackt) und
haben keine CORS-Header. `scripts/update-advanced-stats.mjs` lädt sie deshalb beim Deployment, wertet sie
im Stream aus und schreibt die Kennzahlen aller Teams (rund 28 KB) nach `public/data/advanced-stats.json`
(Regular Season und Playoffs getrennt, Offense und Defense). Die Definitionen folgen den üblichen
nflfastR-Konventionen: Dropbacks (inkl. Sacks und Scrambles) und Läufe, ohne Kneels, Spikes und
Two-Point-Versuche; Success = EPA > 0.

Für die Tendenzen lädt das Skript zusätzlich das FTN-Charting der Saison (rund 6 MB CSV) und verknüpft es
über Spiel- und Play-ID mit denselben Plays. Unplausible Einträge – etwa 56 Pass-Rusher – werden verworfen.
Fehlt das Charting oder scheitert der Download auch im zweiten Anlauf, erscheinen die übrigen Werte
trotzdem, nur ohne Tendenzen; die App blendet sie dann mit einem Hinweis aus.

Pressures und Time to Throw stehen nicht in den Play-by-Play-Daten. Pro Football Reference zählt je
Quarterback und Spiel, wie oft er unter Druck geriet (gehetzt, getroffen oder gesackt). Das Skript summiert
das je Team und Spiel und teilt durch die Dropbacks aus dem Play-by-Play – für die Defense mit den Werten
der gegnerischen Quarterbacks. Next Gen Stats liefert die Zeit bis zum Wurf je Quarterback und Woche (erst
ab 15 Pässen), gewichtet nach Pässen. Werte pro Play – etwa EPA unter Druck – gibt es während der Saison
nicht: Die Pressures pro Play veröffentlicht nflverse erst nach der Saison. Beide Quellen aktualisiert
nflverse zu anderen Zeiten als das Play-by-Play, das jüngste Spiel kann dort einen Tag später auftauchen. Die
Pressure-Quote zählt deshalb nur Spiele mit Daten von Pro Football Reference, und die Quellenzeile der App
nennt, wie viele das sind. Fehlt eine der beiden Quellen ganz, fehlen nur ihre Spalten, wie beim FTN-Charting.

Aus denselben Plays entsteht `public/data/game-stats.json` mit den Werten jedes Spiels (zur Mitte der Saison
rund 126 KB, gepackt 23 KB; am Saisonende etwa 185 KB). Die Spielseite zeigt sie im Tab „Team-Stats“ über
dem Boxscore. Schlüssel ist `Spieltyp-Auswärtsteam-Heimteam` mit ESPN-IDs – eindeutig, weil sich zwei Teams
pro Spieltyp höchstens einmal mit demselben Heimteam treffen, und unabhängig von Spielort und Woche. Die
Pass-Rate über Erwartung erscheint erst ab 10 neutralen Plays, Time to Throw nur, wenn Next Gen Stats einen
Quarterback mit mindestens 15 Pässen führt. Live gibt es die Werte nicht: Sie erscheinen mit dem nächsten
täglichen Build, Pressures und Time to Throw manchmal einen Tag später.

Dazu kommt pro Spiel eine Datei mit den Werten der Spieler (`public/data/games/<Saison>/<Spiel>.json`, rund
4 KB, gepackt gut 1 KB – die Spielseite lädt nur die eine). Sie zeigt im Tab „Spieler“ unter „Advanced“:
Passing (Dropbacks, EPA mit QB-EPA, Success Rate, CPOE, Pressure-Quote laut PFR, Time to Throw laut NGS),
Laufspiel (ohne Scrambles und Kneels, Läufe ab 10 Yards), Passempfang (Targets, Anteil, aDOT, Yards nach dem
Catch, EPA) und Pass Rush (Pressures, Sacks, Hurries und QB-Hits je Verteidiger aus `advstats_week_def`).
Anders als bei den Team-Werten zählen hier – wie im Boxscore daneben – nur tatsächlich gelaufene Spielzüge.
Namen und ESPN-IDs (für den Link zur Spielerseite) kommen aus `rosters/roster_<Saison>.csv`; fehlt die Datei,
stehen die Kurznamen aus dem Play-by-Play da. Klappt der Download nicht, übernimmt das Skript auch diese
Dateien von der veröffentlichten Seite.

In der Saison (September bis Februar) baut der Workflow die Seite zusätzlich täglich um 11:17 UTC neu –
nflverse aktualisiert die Daten gegen 9–10 Uhr UTC. Klappt der Download nicht, übernimmt das Skript die
zuletzt veröffentlichte Datei und meldet eine Warnung, der Deploy läuft trotzdem durch. Vor dem ersten
Spiel einer Saison gibt es noch keine Datei bei nflverse; dann bleibt die Vorsaison stehen und die App
zeigt einen Hinweis statt Werten der falschen Saison.

Alle Antworten werden direkt in schlanke App-Modelle normalisiert (`src/api/normalize.ts`,
`src/api/sleeper.ts`, `src/api/player.ts`) und in IndexedDB zwischengespeichert. Die App startet
dadurch sofort mit den letzten Daten und funktioniert auch offline.

## Entwicklung

Voraussetzung: Node.js ≥ 22.

```bash
npm install
npm run dev          # Dev-Server auf http://localhost:5173
npm run build        # Typecheck + Produktions-Build nach dist/ (inkl. 404.html für Deep-Links)
npm run preview      # Produktions-Build lokal ansehen
npm run lint         # ESLint
npm test             # Vitest – Normalisierung gegen echte API-Antworten (src/api/__fixtures__)
npm run update:teams # Team-Stammdaten von ESPN neu laden
npm run update:advanced # Advanced Stats aus nflverse-Daten berechnen (für den Dev-Server; `-- --season 2025` für eine andere Saison)
npm run generate:icons # App-Icons aus dem SVG-Motiv neu erzeugen
```

### Aufbau

```
src/
  api/          ESPN- und Sleeper-Client, Normalisierung, TanStack-Query-Hooks
  components/   UI-Bausteine (Layout, Navigations-/Tab-Leiste, Gesten, GameCard, Charts, …)
  pages/        eine Datei pro Route (werden einzeln nachgeladen)
  lib/          Formatierung (deutsch), Einstellungen, Team-Stammdaten, Navigation
                (Tab-Stapel, Seitenübergänge), Plattform-Erkennung, Hilfsfunktionen
  data/         eingebettete Team-Stammdaten
scripts/        Build-Hilfen (404.html, Team-Daten, Advanced Stats, Icons)
```

Stack: Vite, React 19, TypeScript, React Router, TanStack Query (mit IndexedDB-Persistenz),
Tailwind CSS 4, vite-plugin-pwa (Workbox).

## Deployment auf GitHub Pages (nfl.fredie.io)

Der Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) baut und testet jeden
Push und jeden Pull Request; Pushes auf `main` werden auf GitHub Pages veröffentlicht. In der Saison
läuft er außerdem täglich, um die Advanced Stats zu aktualisieren (siehe oben). Für öffentliche
Repositories kosten die Läufe keine Actions-Minuten. GitHub deaktiviert zeitgesteuerte Workflows nach
60 Tagen ohne Aktivität im Repository – dann unter *Actions → Build & Deploy* wieder aktivieren.

Einmalige Einrichtung:

1. **Pages aktivieren:** Repository → *Settings → Pages → Build and deployment → Source:
   „GitHub Actions“*.
   Hinweis: Für **private** Repositories setzt GitHub Pages einen kostenpflichtigen Plan voraus
   (GitHub Pro/Team/Enterprise). Mit GitHub Free muss das Repository öffentlich sein.
   Die veröffentlichte Seite selbst ist in jedem Fall öffentlich erreichbar.
2. **DNS:** beim DNS-Anbieter von `fredie.io` einen CNAME-Eintrag anlegen:
   `nfl` → `friewerts.github.io`
3. **Eigene Domain:** *Settings → Pages → Custom domain:* `nfl.fredie.io` eintragen und speichern,
   sobald der DNS-Check grün ist **„Enforce HTTPS“** aktivieren (das Zertifikat stellt GitHub
   automatisch aus, das kann bis zu ~1 h dauern).
4. Optional, aber empfohlen: die Domain unter *GitHub → Settings (Account) → Pages → Verified domains*
   verifizieren, um Domain-Übernahmen zu verhindern.
5. Auf `main` pushen (oder den Workflow manuell starten) – fertig.

`public/CNAME` enthält die Domain ebenfalls (für den Fall eines Branch-basierten Deployments);
beim Deployment per GitHub Actions maßgeblich ist die Einstellung aus Schritt 3.

Deep-Links wie `/teams/kc` funktionieren über `404.html` (Kopie der `index.html`); nach dem ersten
Besuch übernimmt der Service Worker die Navigation.

## Hinweise

Kein offizielles Angebot der NFL, von ESPN, Sleeper, nflverse, FTN oder Pro Football Reference. Team-Namen und
Logos sind Marken ihrer jeweiligen Inhaber; die Logos werden direkt vom ESPN-CDN geladen. Das App-Icon ist ein eigenes Motiv.
