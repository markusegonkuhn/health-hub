# Health Hub: Was die Daten hergeben, und was davon wirklich zählt

Ergänzt `concept.md`: welche Kennzahlen belastbar sind und in welcher Reihenfolge die Auswertungen
gebaut werden. Grundlage sind die Daten, die die drei Quellen tatsächlich liefern: Fitbit über die
Google Health API, Polar H10 und Blutdruck.

**Kurzfassung:** Der Wert der App liegt nicht in mehr Zahlen, sondern in drei Dingen:

1. **Abweichungen vom eigenen Normal früh sehen**: mehrere Signale gleichzeitig, nicht ein Wert.
2. **Die vier Marker mit der stärksten Evidenz sauber verfolgen**: Blutdruck, Fitness (VO2max),
   Ruhepuls, Pulserholung.
3. **Eigene Experimente auswerten**: Was macht Alkohol, spätes Training, kurzer Schlaf mit *meinen*
   Werten?

Alles andere ist Beiwerk oder Rauschen.

---

## 1. Wie gut ist die Evidenz? Eine ehrliche Einordnung

| Kennzahl | Was sie aussagt | Evidenz | Verlässlichkeit der Messung |
|---|---|---|---|
| **Blutdruck (Heimmessung, ESH)** | Wichtigster beeinflussbarer Risikofaktor für Herzinfarkt und Schlaganfall | Sehr stark (Leitlinien, große Kohorten) | Gut, wenn das Protokoll stimmt |
| **Kardiorespiratorische Fitness (VO2max)** | Stärkster einzelner Prädiktor für Sterblichkeit, stärker als Rauchen oder Diabetes in manchen Kohorten (Mandsager 2018, JAMA Netw Open; Kodama 2009, JAMA: pro MET ca. 13 % weniger Sterblichkeit) | Sehr stark | Absolutwert aus Wearables ± mehrere ml/kg/min; **Trend** ist brauchbar |
| **Ruhepuls** | Höher = höheres Risiko (Meta-Analyse Zhang 2016, CMAJ: pro 10 bpm ca. 9 % mehr Sterblichkeit). Kurzfristig: Infekt, Übertraining, Stress, Alkohol | Stark | Gut (nachts gemessen) |
| **Pulserholung nach Belastung (HRR60)** | ≤ 12 bpm nach 1 min mit erhöhtem Risiko verbunden (Cole 1999, NEJM) | Stark (klinische Belastungstests) | Gut mit H10; mit Fitbit-Trainings brauchbar, wenn das Ende klar ist |
| **Schritte** | Sterblichkeit sinkt bis ca. 8.000–10.000/Tag (unter 60 J.), dann Plateau (Paluch 2022, Lancet Public Health) | Stark | Gut |
| **Bewegungsminuten (moderat/intensiv)** | WHO: 150–300 min moderat oder 75–150 min intensiv pro Woche | Stark | Gut über Pulszonen |
| **Schlafdauer** | U-Kurve: dauerhaft < 6 h und > 9 h ungünstig (Cappuccio 2010) | Stark | Gut |
| **Schlafregelmäßigkeit** | Regelmäßige Schlafzeiten sagten Sterblichkeit besser voraus als die Dauer (Windred 2024, Sleep, UK Biobank) | Gut, neu | Gut (Start-/Endzeiten) |
| **Mehrere Signale gleichzeitig verändert** (Ruhepuls ↑, HRV ↓, Temperatur ↑, Atemfrequenz ↑) | Frühzeichen von Infekten, oft 1–3 Tage vor Symptomen (Mishra 2020, Nat Biomed Eng; Radin 2020, Lancet Digit Health; Smarr 2020, Sci Rep) | Mittel bis gut | Gut, wenn gegen eigenes Normal |
| **HRV (RMSSD) gegen eigenes Normal** | Kurzfristig: Erholung/Belastung; HRV-gesteuertes Training zeigt in kleinen Studien leicht bessere Fitnessgewinne | Mittel | Nachts gut; Einzeltage verrauscht, **nur 7-Tage-Mittel** deuten |
| **Herzrhythmus (Vorhofflimmern-Hinweise)** | Unregelmäßigkeitshinweise aus Wearables haben hohe Trefferquote (Fitbit Heart Study, Lubitz 2022, Circulation) | Gut für **Screening**, nicht Diagnose | H10-EKG gut; Fitbit-PPG nur Hinweis |
| **Nächtliche Sauerstoffsättigung** | Viele Abfälle können auf Schlafapnoe hinweisen | Schwach bis mittel für Handgelenk-Geräte | Handgelenk-SpO2 ungenau; nur als Anstoß zum Arzt |
| **Schlafphasen (Tief/REM)** | Für Einzelnächte wenig aussagekräftig | Schwach | Fitbit-Phasen gegenüber Schlaflabor nur mäßig genau |
| **Kalorien, „Readiness-Scores“** | Nicht belastbar | — | Bewusst nicht drin (siehe concept.md) |

---

## 2. Ausbaustufen (nach Nutzen sortiert)

### Stufe 1: „Etwas stimmt nicht“-Frühwarnung (hoher Nutzen, wenig Aufwand)

**Idee:** Pro Nacht für Ruhepuls, HRV, Hauttemperatur und Atemfrequenz ausrechnen, wie weit der Wert
vom eigenen 60-Tage-Normal abweicht (in Standardabweichungen, „z-Wert“). Ein Hinweis kommt erst, wenn
**mindestens zwei Signale** gleichzeitig in die ungünstige Richtung abweichen, oder eines stark und
zwei Tage in Folge.

- **Warum:** Genau dieses Muster ist in den Infekt-Studien das zuverlässigste Signal. Ein einzelner
  schlechter HRV-Wert ist Rauschen; vier Signale gleichzeitig sind es selten.
- **Im Dashboard:** eine Zeile auf „Heute“, z. B. „Ruhepuls +6, HRV −18 %, Temperatur +0,4 °C
  gegenüber normal, Muster wie bei beginnendem Infekt. Heute eher Pause.“
- **Daten:** alles schon im Archiv.

### Stufe 2: Fitness-Trend aus den Trainings (hoher Nutzen, mittlerer Aufwand)

Fitbit-Trainings kommen mit voller Pulskurve, Läufe teils mit Distanz und Pace. Daraus:

- **Pulserholung (HRR60) pro Training als Trend:** Die Air setzt das Trainingsende oft Minuten zu
  spät; dann ist ein „Erholungswert“ wertlos. Die App zeigt HRR60 deshalb nur, wenn der Puls am Ende
  noch nahe am Maximum lag. Besser: das Belastungsende aus der Pulskurve selbst erkennen (steilster
  Abfall nach einer Plateauphase), oder harte Einheiten mit dem H10 und „Belastung beendet“.
- **VO2max-Schätzung aus Läufen** (concept.md §5.5): Puls gegen Tempo auf gleichmäßigen Abschnitten,
  auf die maximale Herzfrequenz hochgerechnet. Fitbit liefert nicht für jedes Gerät einen
  VO2max-Wert, deshalb selbst rechnen. Aussagekräftig ist der Monatstrend, nicht die Zahl.
- **Puls bei gleichem Tempo:** gleicher Lauf, niedrigerer Puls = fitter. Einfach, robust, motivierend.
- **Herzfrequenz-Maximum** aus den echten Daten statt aus der Altersformel.

### Stufe 3: Wochenbilanz Bewegung (mittlerer Nutzen, wenig Aufwand)

- Moderate und intensive Minuten pro Woche aus den Pulszonen, gegen die WHO-Ziele (150/75 min).
- 7-Tage-Mittel der Schritte gegen die Plateau-Schwelle (ca. 8.000).
- Verteilung locker/intensiv (wie viel Prozent der Trainingszeit in hohen Zonen).

### Stufe 4: Schlaf als Gewohnheit, nicht als Phasen (mittlerer Nutzen, wenig Aufwand)

- **Schlafregelmäßigkeit:** Streuung von Einschlaf- und Aufwachzeit über 14 Tage, Wochenende vs. Woche
  („sozialer Jetlag“).
- **Nächtlicher Pulsabfall:** Puls im Schlaf gegenüber Tagesruhe; ein fehlender Abfall ist ein
  Belastungszeichen.
- Schlafphasen nur als 30-Tage-Mittel zeigen, nie pro Nacht bewerten.

### Stufe 5: Eigene Experimente (hoher Nutzen, mittlerer Aufwand)

Ein einfacher Tagesvermerk (Häkchen am Abend: Alkohol, spätes Essen, Sauna, Training nach 20 Uhr,
Stress, krank). Die App vergleicht danach die Nächte mit und ohne Vermerk: HRV, Ruhepuls,
Schlafdauer, Tiefschlaf.

- **Warum:** Die Wirkung ist individuell sehr verschieden. Für Alkohol ist der Effekt auf nächtliche
  HRV und Ruhepuls gut belegt und meist deutlich sichtbar.

### Stufe 6: Rhythmus und Blutdruck vertiefen

- **H10-Ruhe-EKG** mit echter EKG-Kurve (Polar PMD) und PDF für den Arzt.
- **Fitbit-Unregelmäßigkeitshinweise** zusätzlich abrufen (eigener Berechtigungsbereich
  `irn.readonly`, die Air unterstützt das). Braucht eine neue Freigabe bei Google.
- **Blutdruck:** Morgen vs. Abend, Zusammenhang mit Schlaf und Ruhepuls, Erinnerung an die
  ESH-Messwoche alle 3 Monate.
- **Nächtliche SpO2-Abfälle zählen** (Anteil der Nacht unter 90 %, Zahl der Abfälle um ≥ 3 %): nur als
  Hinweis, ob ein Gespräch über Schlafapnoe sinnvoll ist.

### Stufe 7: Arzt-Bericht

Ein PDF pro Quartal: Blutdruck-Mittel nach ESH, Ruhepuls- und Fitness-Trend, auffällige Rhythmus-
Messungen mit EKG-Ausschnitt, Schlafdauer und -regelmäßigkeit. Eine Seite, die ein Arzt in zwei
Minuten liest.

---

## 3. Was die App auf ein anderes Level hebt

1. **Gegen dich selbst messen, nicht gegen Normwerte.** Das Band im Verlauf ist schon so gebaut. Das
   ist der wichtigste Unterschied zu Fitbit und Co., die vor allem Tageswerte und Punktzahlen zeigen.
2. **Signale kombinieren statt einzeln deuten.** Ein Hinweis, der auf zwei bis vier Signalen beruht,
   ist viel seltener falsch als einer pro Kennzahl.
3. **Nur zeigen, was belegt ist, und die Unsicherheit mit anzeigen.** Keine selbst ausgedachten Scores,
   bei Schätzwerten (VO2max) immer den Trend statt der Zahl betonen.
4. **Langfristig denken.** Die wirklich wichtigen Marker (Fitness, Blutdruck, Ruhepuls) ändern sich über
   Monate. Die App sollte dafür Monats- und Quartalsansichten haben, nicht nur „heute“.
5. **Vom Messen zum Handeln.** Jeder Hinweis endet mit einer konkreten Option: „heute locker“,
   „Messwoche Blutdruck starten“, „mit Arzt besprechen“.
6. **Dein eigenes Archiv.** Die Rohdaten liegen jetzt bei dir. Wenn Google die Schnittstelle ändert
   oder du das Gerät wechselst, bleibt die Historie, und jede neue Auswertung lässt sich rückwirkend
   rechnen.

---

## 4. Grenzen, die man kennen sollte

- **Einzelwerte sind Rauschen.** Eine Nacht mit niedriger HRV sagt fast nichts; erst das 7-Tage-Mittel.
- **Handgelenk-Sensoren** sind bei SpO2, Schlafphasen und Kalorien ungenau; bei Ruhepuls, nächtlicher
  HRV und Temperaturabweichung brauchbar.
- **Wearable-VO2max** ist eine Schätzung mit mehreren ml/kg/min Fehler; nur der Trend zählt.
- **Keine Diagnosen.** Hinweise sind Anlässe, mit einem Arzt zu sprechen, kein Ersatz dafür.
- **Lücken:** Puls und SpO2 kommen laufend an, die Nacht-Auswertungen (Ruhepuls, HRV, Schlaf,
  Temperatur) aber nur, wenn das Gerät nachts getragen wurde und Fitbit die Nacht ausgewertet hat.
  Eine Frühwarnung funktioniert nur mit lückenlosen Nächten; die App meldet fehlende Nächte über
  2 Tage selbst.

---

## 5. Vorschlag für die Reihenfolge

| Schritt | Aufwand | Nutzen |
|---|---|---|
| Frühwarnung aus kombinierten Abweichungen + Lückenhinweis | ½ Tag | hoch |
| HRR60-Trend und Puls-bei-Tempo aus vorhandenen Trainings | ½ Tag | hoch |
| Wochenbilanz Bewegung (WHO-Minuten, Schritte) | ¼ Tag | mittel |
| Schlafregelmäßigkeit + nächtlicher Pulsabfall | ½ Tag | mittel |
| Tagesvermerke + Vergleich | 1 Tag | hoch |
| VO2max aus Läufen | 1 Tag | hoch, aber Schätzung |
| H10-EKG + Arzt-PDF | 1–2 Tage | hoch beim Arzttermin |
