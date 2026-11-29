# Health Hub — Projektregeln

Fachliches Konzept (Kennzahlen, Schwellen, Messprotokolle): `docs/concept.md`. Vor Änderungen an
Kennzahlen dort nachlesen; Abweichungen dort festhalten.

## Stand
Prototyp als PWA (statt Ionic/Capacitor aus dem Konzept): Web Bluetooth in Chrome auf Android
reicht für den H10. Ob das Projekt später in eine andere App wandert, ist offen.
Deshalb: Fachlogik in Services und reinen Helfern halten, nicht in Komponenten.

## Sprache
- UI-Texte: Deutsch, ausschließlich über `frontend/src/app/core/i18n/translations.de.ts`.
- Backend liefert nie Sätze, nur `{ errorKey }`; die PWA übersetzt.
- Code, Identifier, Endpunkte, DB-Felder, Kommentare, Commit-Messages: Englisch.

## Architektur
- Backend pro Feature: `modules/<feature>/{router,controller,service}.ts`. Reine Mathematik
  (RR-Analyse, Baselines, Kalendertage) in `utilities/`, mit `*.spec.ts` daneben (`npm test`).
- Frontend: Component dünn, Logik in `core/services/`, reine Funktionen in `core/helpers/`.
- Kalendertage immer als `YYYY-MM-DD`-String in `Europe/Berlin` (`utilities/calendar-date.ts`).

## Styling
- Keine Inline-Styles, keine Ad-hoc-Utility-Klassen. Tokens aus `styles/_variables.scss`,
  Farben aus `styles/_theme.scss`. Klasse in 2+ Komponenten → globale Datei unter `styles/`.

## Datenschutz
Gesundheitsdaten (Art. 9 DSGVO):
- keine Drittanbieter-Requests aus der PWA, kein Analytics, keine externen Fonts
- keine Messwerte ins Log
- neue Endpunkte immer hinter `requireAuth` und auf `userId` gefiltert
- Blutdruck-Fotos liegen in `server/data/` (gitignored), nie im Repo
- Einzige externe Dienste: Google Health API (Fitbit) und Claude API (Foto-Erkennung)

## Grenzen
Hinweise dienen der Selbstbeobachtung, keine Diagnosen. Texte entsprechend formulieren.
