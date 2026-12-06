# Redesign: Digital → Digital Next

Digital Next ersetzt die Swing-Oberfläche von Digital v0.31 durch eine Electron-App mit React. Simulation, Tests, Analyse und Dateiformat kommen unverändert aus Digitals Java-Kern (siehe [PLAN.md](PLAN.md)).

## Vorher und nachher

Alle Bilder zeigen dieselbe Schaltung ([docs/demo/Mehrheit.dig](docs/demo/Mehrheit.dig), Mehrheitsentscheider mit Testfall). Die Vorher-Bilder kommen aus dem installierten Digital v0.31 (gleiches Jar, gerendert mit [next/scripts/original-shots](next/scripts/original-shots/OriginalShots.java)), die Nachher-Bilder aus dem UI-Test [next/tests/screenshots.spec.ts](next/tests/screenshots.spec.ts).

| Ablauf | Digital v0.31 | Digital Next |
|---|---|---|
| Schaltung bauen | ![](docs/screenshots/before/1-build.png) | ![](docs/screenshots/after/1-build.png) |
| Simulieren (A=1, B=1) | ![](docs/screenshots/before/2-simulate.png) | ![](docs/screenshots/after/2-simulate.png) |
| Testen | ![](docs/screenshots/before/3-test.png) | ![](docs/screenshots/after/3-test.png) |
| Wahrheitstabelle | ![](docs/screenshots/before/4-truthtable.png) | ![](docs/screenshots/after/4-truthtable.png) ![](docs/screenshots/after/4-kmap.png) |
| Export | ![](docs/screenshots/before/5-export.png) | ![](docs/screenshots/after/5-export.png) |
| Dunkelmodus | (nur schwarzes Farbschema der Fläche) | ![](docs/screenshots/after/2-simulate-dark.png) |
| Start ohne Datei | Tutorial-Dialog | ![](docs/screenshots/after/0-start.png) |
| Endlicher Automat | eigenes Swing-Fenster | ![](docs/screenshots/after/6-fsm.png) |
| Wahrheitstabelle bearbeiten | eigenes Swing-Fenster | ![](docs/screenshots/after/7-table-editor.png) |

## Was sich für die Nutzerin oder den Nutzer ändert

1. **Bauteile finden.** Digital versteckt Bauteile in einem Menü mit Untermenüs. Next zeigt sie links mit Symbol, sucht nach Name und Funktion ("addierer", "flip") und merkt sich die zuletzt genutzten.
2. **Eigenschaften.** Digital öffnet für jede Änderung einen modalen Dialog. Next zeigt die Eigenschaften rechts; jede Änderung wirkt sofort und ist ein Undo-Schritt.
3. **Leitungen.** Digital startet eine Leitung mit einem Klick ins Leere und hängt sie an den Zeiger. Next zieht Leitungen von Pins, rechtwinklig, mit gestrichelter Vorschau. Der Klick-Modus von Digital bleibt erhalten.
4. **Verschieben.** In Digital reißt ein einzeln verschobenes Bauteil seine Leitungen ab. In Next gehen angeschlossene Leitungsenden mit.
5. **Simulation.** Ein Knopf, Leertaste zum Starten und Stoppen. Grüner Rahmen und Leiste zeigen den Modus, Bearbeiten ist sichtbar gesperrt. Fehler erscheinen über der Fläche, betroffene Teile sind rot markiert, kein Dialog blockiert.
6. **Tests.** Ergebnis im Panel unter der Schaltung. Fehlerzeilen zuerst, "erwartet X" direkt neben dem gefundenen Wert.
7. **Analyse.** Wahrheitstabelle, Ausdrücke und KV-Diagramm in einem Blatt. "Schaltung erzeugen" öffnet einen Tab.
8. **Mac.** Echte Menüleiste, ⌘-Kürzel, Tabs, Dunkelmodus, Dateizuordnung, eigenes Icon, kein Java nötig.

## Selbstprüfung gegen ux-craft

Geprüft wurde mit dem Ablauf aus dem Skill (Kontext, wie ein Nutzer verwenden, Probleme in Nutzerworten, messen, beheben, prüfen). Gemessen und geprüft wurde mit Playwright in Electron und mit JUnit im Kern.

### Die acht Grundsätze

| Grundsatz | Umsetzung | Beleg | Offen |
|---|---|---|---|
| 1. Kein Warten | Fenster erscheint erst mit fertigem ersten Bild (`ready-to-show`). Sidecar startet parallel zum Fenster. SVG-Fragmente werden je Inhalt einmal gesendet und gecacht. Simulationsbilder sind auf 30/s begrenzt. | Sidecar-Start mit Bibliothek und Datei ≈ 0,9 s; E2E-Ablauf "Schaltung bauen und simulieren" 1,8 s. | Kein Messwert für sehr große Schaltungen (> 2000 Bauteile). |
| 2. Nichts bewegt sich ungefragt | Leiste über der Fläche hat feste Höhe; Panels öffnen nur auf Befehl. Neue Daten ändern die Ansicht nicht (Zoom/Position bleiben). | Sichtprüfung der Screenshots; Ansicht ist je Dokument gespeichert. | Unteres Panel verkleinert die Fläche ohne Anker auf die Auswahl. |
| 3. Absicht vor Aktion | Klick und Ziehen sind durch 4 px getrennt (`DRAG_THRESHOLD_PX`). Leertaste: Tippen startet die Simulation, Halten + Ziehen verschiebt die Ansicht. Jede Geste hat Esc, `pointercancel`, `lostpointercapture`, Fenster-Blur. | `Canvas.tsx` (Gesten als Zustände `press`, `move`, `wire`, `marquee`, `pan`, `sim`). | Kein Test für Abbruch mitten im Ziehen. |
| 4. Rückmeldung am Ort | Mehrbit-Eingang: Feld direkt am Bauteil. Simulationsfehler: rote Markierung an Bauteil und Leitung. Speichern: kurze Meldung nur nach Erfolg. | Screenshots, `InputPopover.tsx`. | — |
| 5. Bewegung erklärt | Keine Animationen außer 120 ms beim Schalter. Keine Dauer-Animation (kein Puls, kein Spinner). Befehlspalette öffnet ohne Animation. | `app.css`; `prefers-reduced-motion` schaltet Übergänge ab. | — |
| 6. Eine Hierarchie | Ein Primärknopf je Ansicht: "Simulieren" (grün). Abstände aus einer 4/8-Skala, fünf Schriftgrößen. | `tokens.css`. | Palette hat noch zwei Darstellungen (Raster und Liste bei Suche). |
| 7. Plattform respektieren | Native Menüleiste, ⌘-Kürzel, keine Hand-Cursor, Systemschrift, Dunkelmodus aus dem System. Ein-Tasten-Kürzel wirken nicht in Textfeldern. Rollen und Labels für Tabs, Listen, Dialoge. | `commands.ts` (`displayOnly`), `isTyping()`. | Kein Test mit VoiceOver. |
| 8. Arbeit schützen | Datei wird nur von Digitals eigenem Serializer geschrieben. Ungesicherte Tabs fragen beim Schließen und Beenden. Unbenannte Schaltung mit Inhalt zählt als ungesichert. Jede Bearbeitung ist widerrufbar. Externe Änderung lädt nur ohne ungesicherte Änderungen neu. | `CompatibilityTest` (Byte-gleich für alle Beispiele), `compat-check.sh` (330 Beispiele + eigene Dateien gegen v0.31). | Kein automatisches Zwischenspeichern bei Absturz. |

### Häufige Fehler aus dem Skill ("most common misses")

| Fehler | Stand |
|---|---|
| Kein Plan für Lade- und Leerzustände | Startseite ohne Datei, Hinweis in der leeren Schaltung, Leerzustände in Tests, Messwerten, Suche. |
| Layout springt, wenn Daten kommen | Fenster erscheint erst nach dem ersten Bild; die App blendet erst nach der Sidecar-Antwort ein. |
| Kein Tastaturweg | Alle Befehle im Menü und in der Befehlspalette (⌘K); Palette mit Pfeilen und Enter; Pfeiltasten verschieben. Offen: Bauteile auf der Fläche nur mit der Maus auswählbar. |
| Hover-only-Aktionen | Keine. Tab-Schließen ist auch per mittlerer Maustaste und ⌘W erreichbar. |
| Fehlende Abbruchwege für Gesten | Esc, Fenster-Blur, `pointercancel` beenden jede Geste. |

### Gefundene und behobene Probleme (in Nutzerworten)

| Problem | Ursache | Behebung | Beleg |
|---|---|---|---|
| "Ich klicke auf den Eingang, aber nichts passiert." | Interaktoren der Bauteile waren nicht mit dem Modell verbunden. | `connectToGui` wie in Digital. | `SidecarTest.testClickTogglesInput`, E2E-Test. |
| "Die Analyse zeigt nur einen Fehler, keine Tabelle." | Minimierung bricht bei > 12 Variablen ab und nahm die Tabelle mit. | Tabelle bleibt, Fehler nur beim Ausdruck. | Screenshot 8-Bit-Addierer. |
| "Der Dunkelmodus greift nicht." | `prefers-color-scheme` folgte `nativeTheme` nicht zuverlässig. | Hauptprozess setzt `data-theme`. | Dunkle Screenshots. |
| "Automatische Läufe nehmen mir den Fokus." | Test-Fenster wurden kurz aktiviert bzw. im aktiven Space gezeigt. | Testmodus rendert offscreen, Test-Electron ist `LSUIElement`, Java-Tests mit `apple.awt.UIElement`. | Fenster-Zählung während der Tests: 0. |

### Zweite Runde: Probleme aus dem echten Gebrauch

Der erste Stand bestand alle Tests, war aber im Alltag schlecht bedienbar. Die Rückmeldungen zeigen, was automatische Tests nicht gefunden haben:

| Problem (Nutzerworte) | Ursache | Behebung | Test |
|---|---|---|---|
| "Wenn ich draufklicke oder ziehe, mache ich nur einen neuen Pfad." | Der Pin-Bereich war in Bildschirmpixeln fest; herausgezoomt deckte er fast das ganze Bauteil. | Im Bauteil gilt nur eine kleine Zone um den Pin; ein ausgewähltes Bauteil verschiebt sich immer; der Zeiger zeigt vorher Verschieben oder Fadenkreuz. | `interaction.spec.ts`: Ziehen bei Zoom 0,4 |
| "Konstanten lassen sich nicht verschieben." | Die Form der Konstante ist nur der Pin-Punkt; die sichtbare "1" ist Text. | Für solche Bauteile zählt der Textbereich als Körper, wie in Digital. | Konstante ziehen |
| "Ich kann keine Abzweigung von einer Leitung machen." | Ziehen auf einer Leitung verschob sie. | Ziehen auf einer Leitung zeichnet eine Abzweigung im rechten Winkel; eine ausgewählte Leitung verschiebt sich. Ziel-Pins und -Leitungen werden markiert. | Abzweigung, Simulation zeigt alle Teile "high" |
| "Pfade um die Ecke sind nicht verbunden." | Leitungen hatten stumpfe Enden; an Ecken blieb eine Kerbe. | Quadratische Linienenden wie in Digitals SVG-Export. | Ecke, beide Schenkel "high" |
| "Command Z geht nicht." | Kürzel liefen nur über das native Menü und hingen an dessen Zustand. | Alle Kürzel laufen in der Oberfläche; Textfelder behalten ⌘Z/⌘A. | ⌘Z, ⇧⌘Z, ⌘A per Tastatur |
| "Tab soll zum nächsten Feld springen." | Die Tab-Reihenfolge lief durch über 100 Palettenknöpfe. | Palettenknöpfe sind aus der Tab-Reihenfolge; Suche und ⌘K erreichen alles. | Tab im Eigenschaftenfeld |
| "Benutzerdefinierte Bauteile haben einen hässlichen gelben Hintergrund." | Digitals Standardfarbe wurde 1:1 übernommen. | Standardfarbe wird zur Design-Farbe; eigene Farben bleiben. | Sichtprüfung |
| "Die Hintergrundfarbe macht gar nichts." | Sie wirkt nur, wenn die Schaltung als Bauteil benutzt wird. Das war nicht sichtbar. | Vorschau des Bauteil-Symbols über den Schaltungseinstellungen. | Sichtprüfung |
| "Das × ist nicht zentriert." | Textzeichen auf der Grundlinie. | SVG-Icons. | Sichtprüfung |
| "Du stiehlst meinen Fokus." | Testläufe zeigten Fenster. | Testmodus rendert offscreen, eigener Datenordner, keine Einzelinstanz-Sperre. | Fenster-Zählung: 0 |

## Feedback zu ux-craft

Siehe Abschlussbericht. Kurz: Der Skill ist stark für Web-Oberflächen und Gesten, aber für eine Editor-Zeichenfläche (CAD, Schaltplan) fehlen Muster wie Raster-Einrasten, Gummiband-Verbindungen und Werkzeugmodi, und für "automatisierte UI-Prüfung ohne den Nutzer zu stören" gibt es keinen Hinweis.
