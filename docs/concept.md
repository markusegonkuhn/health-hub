# Projekt: Persönliches Herz-Kreislauf-Dashboard („Health Hub“)

Eigenes, evidenzbasiertes Gesundheits-Dashboard aus vorhandener Hardware. Kein Whoop-Klon,
sondern die Auswertung, die Whoop/Fitbit nicht liefern: wenige, gut belegte Kennzahlen,
gemessen gegen den eigenen Normalbereich, mit Langzeittrends.

**Nutzer:** eine Person, selbst gehostet. Kein Multi-User, keine Veröffentlichung im Store.

---

## 1. Ziele

1. **Herz-Kreislauf-Status:** Blutdruck, Ruhepuls, Herzrhythmus.
2. **Aktuelle Form:** VO2max-Trend und Pulserholung nach Belastung.
3. **Langzeittrends:** Veränderungen über Wochen und Monate früh erkennen, wenn sich ein Wert
   dauerhaft vom eigenen Normalbereich entfernt.

Nicht-Ziel: Diagnosen. Die App zeigt Auffälligkeiten und empfiehlt dann den Arzt.

---

## 2. Hardware (vorhanden)

| Gerät | Rolle | Daten |
|---|---|---|
| **Google Fitbit Air** | rund um die Uhr, Schlaf | Ruhepuls, HRV (RMSSD, nachts), Schlaf, Hauttemperatur-Abweichung, SpO2, Atemfrequenz, Schritte |
| **Polar H10** | Training + gelegentliches EKG | Herzschlagabstände (RR), EKG 1 Kanal 130 Hz, Beschleunigung |
| **Beurer-Blutdruckmessgerät** (Oberarm, vermutlich ohne Bluetooth) | Blutdruck | Systole, Diastole, Puls — per Foto vom Display |

Das Fitbit Air ist geschlossen: keine eigene Firmware, keine Echtzeitdaten. Daten kommen
mit Verzögerung (Minuten bis ~1 h) über die Synchronisierung der Fitbit-/Google-Health-App.

---

## 3. Datenquellen und Anbindung

### 3.1 Fitbit Air → Google Health API

**Wichtig:** Die alte Fitbit Web API ist seit November 2026 abgeschaltet (HTTP 410).
Nur noch die **Google Health API** mit **Google OAuth 2.0** verwenden.

- Relevante Datentypen: `daily-resting-heart-rate`, `daily-heart-rate-variability`,
  `heart-rate-variability`, `heart-rate`, Schlaf, Hauttemperatur, SpO2, Atemfrequenz, Schritte.
- Endpunkte: `list`, `rollup`, `dailyRollup`; Webhooks sind verfügbar.
- Abfragegrenzen beachten (z. B. max. 14 Tage pro Rollup bei `heart-rate`).
- Die Scopes sind als *Restricted* eingestuft. **Zuerst prüfen**, ob ein Google-Cloud-Projekt
  im Testmodus mit dem eigenen Account als Testnutzer ohne Verifizierung Zugriff bekommt.
- **Fallback, falls die API nicht zugänglich ist:** Health Connect auf Android über die
  Ionic-App auslesen (prüfen, welche Fitbit-Werte dort landen — HRV ist unsicher), oder
  den Datenexport aus dem Google-Konto als Import-Job.

Doku: https://developers.google.com/health

### 3.2 Polar H10 → Ionic-App per Bluetooth LE

- **RR-Intervalle:** Standard-Heart-Rate-Service (`0x180D`, Characteristic `0x2A37`), enthält
  RR in 1/1024 s. Geht mit `@capacitor-community/bluetooth-le` ohne Polar-SDK.
- **EKG:** Polar Measurement Data (PMD) Service. Protokoll ist im Repo
  `polarofficial/polar-ble-sdk` dokumentiert. Entweder PMD direkt über BLE ansprechen oder
  ein kleines Capacitor-Plugin um das native Polar BLE SDK bauen.
- H10 liefert EKG mit 130 Hz in µV.
- Messmodi in der App:
  - **Training:** RR + Puls live, Session speichern, am Ende 60 s Pulserholung aufzeichnen.
  - **Ruhe-EKG:** 3–5 min sitzend, Rohsignal + RR speichern.
  - **Morgenmessung (optional):** 2–3 min liegend direkt nach dem Aufwachen → RMSSD.

### 3.3 Blutdruck → Foto + Texterkennung

- In der App ein Foto vom Display aufnehmen.
- Ziffern auslesen: 7-Segment-Anzeigen sind für Tesseract schwierig. Besser ein Vision-Modell
  (z. B. Claude API) mit strukturiertem JSON-Output `{systolic, diastolic, pulse}`.
- **Immer Bestätigungsdialog** mit editierbaren Werten, bevor gespeichert wird.
- Foto mitspeichern (Nachvollziehbarkeit).
- Falls das Gerät doch Bluetooth hat (Beurer BM 54, BM 85 o. ä.): Beurer HealthManager Pro →
  Health Connect prüfen.

---

## 4. Architektur

Stack wie gewohnt:

- **Mobile:** Ionic + Angular + Capacitor (Android). BLE für den H10, Kamera für Blutdruck,
  optional Health Connect.
- **Backend:** Node.js (TypeScript), REST-API, Cron-Jobs für den Abruf der Google Health API
  und die nächtliche Kennzahlen-Berechnung.
- **Datenbank:** MongoDB, Time-Series-Collections für Rohdaten.
- **Dashboard:** Angular (Web), dieselben Komponenten wie die App wo sinnvoll.

### Collections (Vorschlag)

| Collection | Inhalt |
|---|---|
| `samples` (time series) | Rohwerte: `{ts, source, type, value, unit, meta}` |
| `sessions` | Polar-Sessions: Typ (training/ecg/morning), Start, Ende, RR-Array, Lauf-Metadaten |
| `ecg_raw` | EKG-Rohsignal pro Session (oder GridFS) |
| `bp_readings` | `{ts, systolic, diastolic, pulse, arm, position, photoRef, confirmed}` |
| `daily_metrics` | berechnete Tageswerte: Ruhepuls, HRV, Schlaf, Temp-Abweichung, BP-Mittel |
| `baselines` | rollierende Normalbereiche pro Kennzahl |
| `flags` | ausgelöste Hinweise mit Begründung |

Datenschutz: Gesundheitsdaten. Nur selbst gehostet, verschlüsselte Verbindung, Auth vor allem,
Secrets nicht ins Repo.

---

## 5. Kennzahlen (nur evidenzbasierte)

### 5.1 Blutdruck — wichtigste Kennzahl

Messprotokoll nach europäischer Leitlinie (ESH) für Heimmessung:
- 7 Tage am Stück, morgens und abends, jeweils 2 Messungen im Abstand von 1–2 min.
- 5 min ruhig sitzen, Rücken angelehnt, Arm auf Herzhöhe, immer derselbe Arm.
- Morgens vor Kaffee/Medikamenten, abends vor dem Essen.
- **Auswertung:** Tag 1 verwerfen, Mittelwert aller übrigen Messungen.
- Wiederholung alle 3 Monate (Erinnerung in der App).
- Einordnung Heimmessung: Mittelwert **≥ 135/85 mmHg** gilt als erhöht → Hinweis „mit Arzt besprechen“.

App führt durch das Protokoll (Countdown, Checkliste, welcher Tag, welche Messung).

### 5.2 Ruhepuls

- Quelle: `daily-resting-heart-rate` vom Air.
- Baseline: Median der letzten 60 Tage.
- Hinweis, wenn 7-Tage-Mittel ≥ 5 bpm über Baseline liegt (Infekt, Übertraining, Stress).

### 5.3 HRV (RMSSD)

- Quelle: nächtliche RMSSD vom Air; optional präziser aus der H10-Morgenmessung.
- **Nur gegen sich selbst vergleichen**, nie gegen Normwerte anderer.
- ln(RMSSD) verwenden. Normalbereich = 60-Tage-Mittel ± 1 SD.
- Hinweis, wenn 7-Tage-Mittel unter den Normalbereich fällt.
- H10-Berechnung: Artefakte filtern (RR außerhalb 300–2000 ms und Sprünge > 20 % zum
  Vorgänger entfernen), dann RMSSD.

### 5.4 Hauttemperatur-Abweichung

- Quelle: Air, nächtliche Abweichung vom Normalwert.
- Hinweis bei Abweichung > +0,5 °C an 2 Nächten in Folge (oft frühes Infektzeichen).
  Schwelle erst nach ein paar Wochen Daten justieren.

### 5.5 VO2max — stärkster Einzelmarker für Fitness und Langlebigkeit

- Quelle: Läufe mit H10 (Puls) + Tempo/Strecke (GPS vom Handy oder Air).
- Ansatz: Auf flachen, gleichmäßigen Abschnitten Sauerstoffbedarf nach ACSM-Laufgleichung
  schätzen: `VO2 = 3,5 + 0,2 × v` (v in m/min, ohne Steigung). Lineare Beziehung Puls ↔ VO2
  pro Lauf fitten und auf die maximale Herzfrequenz extrapolieren.
- HFmax: gemessener Höchstwert aus den Daten, sonst Schätzung `208 − 0,7 × Alter`.
- **Absolutwert ist eine Schätzung (± mehrere ml/kg/min). Aussagekräftig ist der Trend.**
  Deshalb nur standardisierte Läufe verwenden (flach, ähnliche Dauer, keine Intervalle).
- Plausibilitätscheck: Vergleich mit dem Cardio-Fitness-Wert von Google, falls verfügbar.
- Anzeige: Monatsmittel + Einordnung in Alters-Perzentile (Referenzwerte z. B. aus FRIEND-Registry).

### 5.6 Pulserholung (HRR60)

- Nach einer harten Belastung: Puls am Belastungsende minus Puls nach 60 s.
- Werte **≤ 12 bpm** sind in Studien mit erhöhtem Risiko verbunden.
- Nur aus Sessions mit klar markiertem Belastungsende (Button in der App oder Tempo-Abfall).

### 5.7 Herzrhythmus (EKG-Check)

- 1-Kanal-EKG ersetzt kein 12-Kanal-EKG beim Arzt. Es geht nur um den Rhythmus.
- Aus RR-Intervallen: Unregelmäßigkeit messen (Variationskoeffizient der RR, Anteil
  Extraschläge über Sprungdetektion).
- EKG-Kurve im Dashboard anzeigen, damit man sie dem Arzt zeigen kann (Export als PDF).
- Bei auffälliger Unregelmäßigkeit: Hinweis „EKG beim Arzt abklären lassen“, keine Diagnose.

### Bewusst nicht drin

- Eigene Blutdruckschätzung aus dem Pulssignal (wissenschaftlich nicht belastbar).
- Stress-/Recovery-Scores mit selbst ausgedachter Gewichtung.
- Kalorien als Kennzahl.

---

## 6. Dashboard

Drei Bereiche, passend zu den Zielen:

1. **Herz-Kreislauf:** letzter 7-Tage-Blutdruck-Mittelwert mit Einordnung, Ruhepuls-Trend,
   Liste der EKG-Checks.
2. **Form:** VO2max-Verlauf (Monatsmittel), Pulserholung pro Session.
3. **Trends:** 12-Monats-Ansicht aller Kennzahlen, jeweils mit eigenem Normalbereich als Band.
   Hinweise (`flags`) als Liste mit Begründung („Ruhepuls seit 9 Tagen 6 bpm über Normal“).

Optional später: tägliche Ampel aus HRV + Ruhepuls + Schlaf + Temperatur.

---

## 7. Umsetzungsreihenfolge

1. **Backend-Grundgerüst** — Node + MongoDB + Auth, Collections, Seed mit Beispieldaten.
2. **Google Health API** — OAuth-Flow, Abruf Ruhepuls/HRV/Schlaf/Temperatur, täglicher Cron.
   Erst klären, ob der Zugriff mit eigenem Account funktioniert (siehe 3.1).
3. **Blutdruck per Foto** — Kamera, Erkennung, Bestätigung, ESH-Messprotokoll mit Erinnerung.
4. **Polar H10** — BLE-Verbindung, RR-Aufzeichnung in Trainings-Session, HRR60.
5. **Kennzahlen + Baselines + Flags** — nächtlicher Berechnungsjob.
6. **Dashboard** — drei Bereiche wie oben.
7. **VO2max** — Laufdaten mit GPS zusammenführen, Schätzung, Trend.
8. **EKG** — PMD-Stream, Rohsignal speichern, Kurve anzeigen, PDF-Export.

Nach Schritt 3 ist der wichtigste Wert (Blutdruck) schon nutzbar.

---

## 8. Offene Punkte

- Google Health API: Zugriff für Einzelperson ohne Verifizierung möglich?
- Welche Fitbit-Air-Daten landen in Health Connect (für den Fallback)?
- Beurer-Modell prüfen: Bluetooth ja/nein.
- Woher kommt GPS bei Läufen: Handy oder Air?
- Hosting: eigener Server / bestehende Infrastruktur?

---

## Hinweis

Alle Kennzahlen und Schwellen dienen der Selbstbeobachtung, nicht der Diagnose.
Auffälligkeiten beim Arzt abklären. Ein jährliches Blutbild (Blutfette, Zucker) ergänzt die Daten.
