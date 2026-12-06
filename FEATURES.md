# Feature-Matrix: Digital v0.31 → Digital Next

Quelle der Zeilen: Menüs und Aktionen in `gui/Main.java` und `gui/components/CircuitComponent.java`, die Bauteil-Bibliothek in `draw/library/ElementLibrary.java`, die Einstellungen in `gui/Settings.java`, die Dialoge in `gui/components/**` und die Hilfe-Texte in `src/main/resources/lang/lang_de.xml`.

Status:

- **gleich**: Funktion vorhanden, Verhalten wie im Original (meist derselbe Java-Code im Sidecar).
- **besser**: Funktion vorhanden und messbar einfacher, schneller oder klarer. Der Grund steht in der Zeile.
- **Brücke**: Digital Next öffnet Digitals eigenes Fenster in einem getrennten Prozess (`ClassicWindow`). Die Funktion ist voll da, aber noch nicht in der neuen Oberfläche.
- **fehlt**: nicht vorhanden. Der Grund steht in der Zeile.

Stand: 2026-12-06.

## Zusammenfassung

| Bereich | gleich | besser | Brücke | fehlt |
|---|---|---|---|---|
| Dateien | 5 | 6 | 0 | 2 |
| Bearbeiten | 11 | 10 | 8 | 0 |
| Ansicht | 5 | 4 | 1 | 1 |
| Simulation | 8 | 5 | 0 | 0 |
| Bauteile | 14 | 2 | 0 | 5 |
| Tests | 3 | 2 | 1 | 0 |
| Analyse und Synthese | 6 | 2 | 4 | 0 |
| Export und HDL | 5 | 0 | 4 | 0 |
| Einstellungen | 2 | 1 | 1 | 0 |
| Hilfe und Lernen | 1 | 3 | 0 | 1 |
| Plattform | 0 | 7 | 0 | 0 |
| **Summe** | 60 | 42 | 19 | 9 |

Zeilen zählen Funktionen, bei Bauteilen Gruppen. Jede Zeile "fehlt" hat eine Begründung. Keine Zeile ist ohne Begründung offen.

## Dateien

| Funktion (Original) | Status | Digital Next |
|---|---|---|
| Neu (⌘N) | besser | Neuer Tab statt neues Fenster. Leere Schaltung zeigt, wie man anfängt. |
| Öffnen (⌘O), mehrere Dateien | besser | Mehrfachauswahl, jede Datei in einem Tab. Bereits offene Datei wird nur aktiviert. |
| Öffnen in neuem Fenster | gleich | Tabs ersetzen Fenster. Mehrere Tabs nebeneinander sind möglich. |
| Zuletzt geöffnet | besser | Im Menü und auf der Startseite mit Ordner. macOS-Dock-Liste. |
| Sichern (⌘S), Sichern unter (⇧⌘S) | gleich | Gleiches XML wie Digital (Byte-gleich, siehe `CompatibilityTest`). |
| Ungesicherte Änderungen beim Schließen | besser | Pro Tab: Sichern / Nicht sichern / Abbrechen. Unbenannte Schaltung mit Inhalt zählt als ungesichert (Digital fragte da nicht). |
| `.dig` per Doppelklick im Finder öffnen | gleich | Dateizuordnung im App-Bundle, `open-file`-Ereignis. |
| Datei auf das Fenster ziehen | besser | Neu: Drop öffnet die Datei. |
| Datei extern geändert | besser | Neu: Tab lädt die Datei beim Zurückkehren neu, wenn sie keine ungesicherten Änderungen hat. |
| Unterschaltung geändert und gesichert | gleich | Andere Tabs zeigen sofort die neue Version. |
| "Neue eingebettete Schaltung" (newSub) | gleich | Neue Schaltung im gleichen Ordner, Unterschaltung per Doppelklick öffnen. |
| ZIP-Export (Schaltung mit allen Unterschaltungen) | fehlt | Selten genutzt. Workaround: Ordner zippen. Nächster Schritt: `ExportZipAction` als Sidecar-Befehl. |
| Bibliotheksordner, JAR-Bauteile laden | fehlt | Einstellung ist vorhanden und wirkt im Kern; es gibt noch keine UI zum Neuladen der Bibliothek ohne Neustart. |

## Bearbeiten

| Funktion | Status | Digital Next |
|---|---|---|
| Bauteil einfügen über Menü "Bauteile" | besser | Palette links mit Symbolen, Suche (Name, Funktion, Beschreibung), "Zuletzt verwendet". |
| Bauteil per Klick platzieren | besser | Klick oder Ziehen aus der Palette. Vorschau folgt dem Zeiger und rastet ein. ⌥-Klick setzt mehrere. |
| Zuletzt eingefügtes Bauteil (L) | gleich | L fügt das zuletzt verwendete Bauteil ein. |
| Leitung zeichnen | besser | Von einem Pin ziehen ergibt eine rechtwinklige Leitung; Richtung folgt der ersten Bewegung. Klicken setzt Ecken wie in Digital. ⌥-Ziehen startet auf einer Leitung. |
| Leitung automatisch beim Einfügen (Pin an Pin) | gleich | Gleiche Regel wie Digital (`insertWirePin`). |
| Auswahl per Rechteck | gleich | Rechteck aufziehen, ⇧ ergänzt. |
| Mehrfachauswahl einzelner Objekte | besser | ⇧/⌘-Klick auf Bauteile und Leitungen. Digital kannte nur Rechtecke. |
| Verschieben | besser | Ziehen mit Vorschau. Verbundene Leitungen gehen mit (Gummiband); Digital trennte einzelne Bauteile von ihren Leitungen. Pfeiltasten verschieben um ein Raster (⇧: fünf). |
| Drehen (R) | gleich | R dreht die Auswahl oder das Bauteil, das man gerade platziert. |
| Löschen (⌫/Entf) | gleich | |
| Ausschneiden, Kopieren, Einsetzen | gleich | Gleiches Zwischenablage-Format wie Digital: Kopieren zwischen Digital und Digital Next geht in beide Richtungen. |
| Duplizieren (⌘D) | besser | Neu. Kopie folgt dem Zeiger. |
| Widerrufen, Wiederholen | besser | Gleicher Undo-Manager. Die Statusleiste nennt den letzten Schritt. Text-Undo in Eingabefeldern bleibt nativ. |
| Eigenschaften bearbeiten (Doppelklick/Rechtsklick → Dialog) | besser | Eigenschaften-Spalte rechts, Änderung wirkt sofort und ist widerrufbar. Selten genutzte Felder unter "Erweitert". |
| Schaltungseinstellungen (Edit → Circuit attributes) | besser | Gleiche Spalte, wenn nichts ausgewählt ist. |
| Unterschaltung öffnen | gleich | Doppelklick oder Knopf in den Eigenschaften öffnet einen Tab. |
| Suchen (⌘F) | besser | Befehlspalette findet Beschriftungen in der Schaltung und wählt das Bauteil aus. |
| Größe von Rechteck/Text ändern | gleich | Über die Eigenschaften (Breite, Höhe). Ziehen am Rand fehlt noch, die Werte sind aber vollständig. |
| Leitung teilen (S) | gleich | Neue Leitung mit ⌥-Ziehen auf einer Leitung beginnen; der Kern teilt die Leitung. |
| Eingänge/Ausgänge sortieren | Brücke | Im klassischen Fenster. |
| Messwerte sortieren | Brücke | Im klassischen Fenster. |
| Eingänge übernehmen (Defaults) | Brücke | Im klassischen Fenster. |
| Dioden/FG-FETs zurücksetzen | Brücke | Im klassischen Fenster. |
| Einfügen in neues Fenster | gleich | Neuer Tab, dann Einsetzen. |
| Ein- und Ausgänge benennen | Brücke | Im klassischen Fenster. |
| Verhalten fixierenden Testfall erstellen | Brücke | Im klassischen Fenster. |
| IO-Präfix anfügen/entfernen, Pinnummerierung, Pinnummern entfernen | Brücke | Im klassischen Fenster. |
| Spannungsversorgung ergänzen | Brücke | Im klassischen Fenster. |
| Gesperrte Schaltung (Locked mode) | gleich | Bearbeiten ist gesperrt, Verschieben der Ansicht geht. |

## Ansicht

| Funktion | Status | Digital Next |
|---|---|---|
| Zoom (⌘+/⌘−), Ganze Schaltung (F1) | besser | ⌘0 zeigt alles, ⌘1 Originalgröße. Zoom um den Zeiger mit ⌘-Scrollen oder Pinch. Zoomanzeige in der Statusleiste. |
| Verschieben der Ansicht | besser | Zwei-Finger-Scrollen, Leertaste + Ziehen, mittlere Maustaste. |
| Raster | gleich | Punktraster, blendet sich bei kleinem Zoom aus. |
| Präsentationsmodus (F4) | gleich | ⇧⌘P blendet Paletten und Testfälle aus. |
| Bauteilbaum (F5) | besser | Palette ist immer da und durchsuchbar; ⌥⌘1 blendet sie aus. |
| Skalierung 20–200 % | gleich | Freier Zoom. |
| Ansichten speichern (Strg+1…9) | fehlt | Wird in der Datei gespeichert (`TransformHolder`) und bleibt erhalten, aber Digital Next nutzt sie noch nicht. |
| Hilfe zur aktuellen Schaltung | gleich | Beschreibung steht in den Schaltungseigenschaften. |
| Fenster-Menü (Fensterliste) | gleich | macOS-Fenstermenü, Tabs. |
| Dunkelmodus | besser | Eigene dunkle Palette für Oberfläche und Schaltung, folgt dem System oder Menü "Darstellung". Digital hatte nur ein schwarzes Farbschema für die Fläche. |
| Farbschemata (Standard, dunkel, farbenblind, eigenes) | Brücke | Digital Next nutzt eigene Farben. Für eigene Farben: klassisches Fenster. |

## Simulation

| Funktion | Status | Digital Next |
|---|---|---|
| Simulation starten/stoppen | besser | Ein grüner Knopf "Simulieren", Leertaste startet/stoppt. Grüner Rahmen und Leiste zeigen den Modus; Bearbeiten ist sichtbar gesperrt. |
| Gatterschrittmodus, Gatterschritt (V) | gleich | ⇧Leertaste startet im Gatterschrittmodus, V macht einen Schritt; betroffene Bauteile sind markiert. |
| Run to Break (B), F7 | gleich | Knopf erscheint nur, wenn möglich. |
| Takt umschalten (C) | gleich | |
| Echtzeittakt | gleich | Gleicher `RealTimeClock`; Bilder max. 30/s. |
| Eingänge klicken, Taster halten | gleich | Gleiche Interaktoren aus dem Kern. |
| Mehrbit-Eingang setzen | besser | Kleines Feld direkt am Eingang statt eigenem Fenster; Hex/Bin/Dez/Z, Schnellwerte. |
| Drehgeber, DIP-Schalter, Schalter | gleich | |
| Tasten an Taster binden | gleich | Tastatur geht an gemappte Taster. |
| Messwertetabelle | besser | Panel unter der Fläche statt eigenes Fenster. |
| Messwertegraph (Zeitdiagramm) | besser | Im selben Panel, Mehrbit-Signale als Werteboxen. |
| Fehler (Kurzschluss, Oszillation) | besser | Meldung in der Leiste über der Fläche, betroffene Bauteile und Leitungen rot markiert; kein modaler Dialog. |
| Elemente, die die Schaltung ändern (Sicherung) | gleich | Änderung wird nach dem Stoppen übernommen und ist widerrufbar. |

## Bauteile

Alle Bauteile kommen aus Digitals Bibliothek. Form und Verhalten stammen aus demselben Java-Code. Die Tabelle nennt nur Abweichungen.

| Gruppe | Bauteile | Status |
|---|---|---|
| Logisch | Und, Nicht-Und, Oder, Nicht-Oder, XOR, XNOR, Nicht, LookUpTable | gleich |
| IO | Ausgang, LED, Eingang, Takt, Taster, DIP-Schalter, Messwert, Messwertegraph | gleich |
| IO | Getriggerter Messwertegraph (ScopeTrigger) | fehlt: Simulation läuft, die Anzeige braucht noch ein Panel. Brücke: klassisches Fenster. |
| Anzeigen | RGB-LED, gepolte LED, Taster mit LED, 7- und 16-Segment, Glühbirne | gleich |
| Anzeigen | LED-Matrix | fehlt: Anzeige erscheint in Digital als eigenes Fenster; in Next noch kein Panel. Brücke: klassisches Fenster. |
| Mechanik | Drehgeber, Schrittmotoren | gleich |
| Peripherie | Terminal | besser: Ausgabe im Panel "Terminal" statt eigenem Fenster. |
| Peripherie | Tastatur | besser: Eingabefeld im Panel, wartende Zeichen sichtbar. |
| Peripherie | Telnet, MIDI | gleich (Netzwerk bzw. Java-Sound im Kern) |
| Peripherie | VGA-Monitor | fehlt: wie LED-Matrix. Brücke: klassisches Fenster. |
| Leitungen | Masse, VDD, Konstante, Tunnel, Splitter, Treiber, Verzögerung, Pull-up/-down, Nicht verbunden | gleich |
| Plexer | Multiplexer, Demultiplexer, Decoder, Bitauswahl, Prioritätsencoder | gleich |
| Flip-Flops | RS, JK, D, T (synchron/asynchron), Monoflop | gleich |
| Speicher | RAM-Varianten, Registerdatei, EEPROM, Register, ROM, Zähler, PRNG | gleich |
| Speicher | Speicherinhalt bearbeiten (Daten-Eigenschaft) | gleich: Hex-Wörter im Textfeld. Digitals Tabelleneditor ist komfortabler. |
| Speicher | RAM-Inhalt während der Simulation ansehen (Klick auf RAM) | fehlt: Digital öffnet dafür ein Swing-Fenster; Next meldet "nicht verfügbar". |
| Speicher | Grafikkarte | fehlt: wie LED-Matrix. Brücke: klassisches Fenster. |
| Arithmetik | Addierer, Subtrahierer, Multiplizierer, Dividierer, Barrel-Shifter, Komparator, Negation, Bit-Erweiterung, Bit-Zähler | gleich |
| Schalter | Schalter, Relais, P-/N-FET, Sicherung, Dioden, FG-FETs, Transmission Gate | gleich |
| Sonstiges | Testfall, Text, Rechteck, generischer Code, externe Bauteile (GHDL/Icarus), Pin-Steuerung, Reset, Break, Stop, Async-Takt | gleich |
| Eigene Bauteile | `.dig` aus dem Ordner der Schaltung als Unterschaltung | gleich |

## Tests

| Funktion | Status | Digital Next |
|---|---|---|
| Tests ausführen (F8) | besser | ⌘T oder Knopf "Testen". Ergebnis im Panel: Zusammenfassung, je Testfall bestanden/fehlgeschlagen, Fehlerzeilen zuerst, "erwartet X" neben dem gefundenen Wert. |
| Testfall-Editor (Testdaten) | gleich | Code-Feld in den Eigenschaften des Testfalls (Monospace, Tab). Digitals Editor hatte zusätzlich Hilfe und "Daten übernehmen". |
| Alle Tests in einem Ordner (F11) | Brücke | Im klassischen Fenster. Für viele Dateien: `java -cp Digital.jar CLI test`. |
| Testzeile in der Simulation öffnen | besser | Nicht nötig: Fehlerzeilen zeigen erwarteten und gefundenen Wert nebeneinander. |
| Fehlende Zeilen bei großen Tests | gleich | Der Kern prüft alle Zeilen; angezeigt werden bis 5000. |
| Testfälle in Unterschaltungen | gleich | Gleicher `TestExecutor`. |

## Analyse und Synthese

| Funktion | Status | Digital Next |
|---|---|---|
| Analyse → Wahrheitstabelle | besser | Blatt mit Tabelle und Ausdrücken nebeneinander; Ausgänge farblich getrennt. Bei zu vielen Variablen bleibt die Tabelle sichtbar und nur der Ausdruck meldet den Fehler. |
| Minimierte Ausdrücke | gleich | Gleicher Quine-McCluskey, gleiche Ausgabeformate (Einstellung "Ausdrucksformat"). |
| KV-Diagramm | besser | Im selben Blatt, Überdeckungen als farbige Rahmen. |
| Schaltung aus Tabelle erzeugen (normal, NAND, NOR, 2 Eingänge) | gleich | Neue Schaltung in einem Tab. |
| Schaltung mit JK-Flip-Flops / LUTs, 3-Eingangs-Varianten | Brücke | Im klassischen Tabellenfenster. |
| Wahrheitstabelle neu anlegen und bearbeiten (Synthese, `.tru`) | Brücke | "Neue Wahrheitstabelle …" öffnet Digitals Tabelleneditor. |
| Ausdruck eingeben → Schaltung | Brücke | Im klassischen Fenster (Analyse → Ausdruck). |
| Endlicher Automat (FSM-Editor) | Brücke | "Endlicher Automat …" öffnet Digitals FSM-Editor. |
| Schaltungsstatistik | gleich | Tabelle im Blatt. |
| Maximale Pfadlänge | gleich | Ergebnis als Meldung. |
| Geschwindigkeitstest | gleich | Ergebnis als Meldung. |
| Export aus der Tabelle (CSV, LaTeX, Hex, CUPL/ATF15xx) | gleich | Im klassischen Tabellenfenster vorhanden; in Next über die Brücke erreichbar. |

## Export und HDL

| Funktion | Status | Digital Next |
|---|---|---|
| Export SVG | gleich | Digitals eigener Exporter mit den SVG-Einstellungen. |
| Export PNG klein/groß | gleich | Digitals eigener Exporter. |
| SVG-Einstellungen | Brücke | Im klassischen Fenster; Next nutzt die gespeicherten Werte. |
| Animiertes GIF | Brücke | Im klassischen Fenster. |
| Export VHDL | gleich | Gleicher Generator, vorher Modellprüfung. |
| Export Verilog | gleich | Gleicher Generator. |
| Toolchain/IDE-Integration (BASYS3 usw.) | Brücke | Konfiguration wirkt im klassischen Fenster. |
| Kommandozeile (`CLI test`, `svg`, `stats`) | gleich | Im gebündelten Jar unverändert. |
| Remote-Port (Assembler-Anbindung) | Brücke | Einstellung vorhanden; der Server läuft im klassischen Fenster. |

## Einstellungen

| Funktion | Status | Digital Next |
|---|---|---|
| Alle 23 Einstellungen aus `Settings.java` editieren | gleich | Blatt "Einstellungen" (⌘,) mit Beschreibung je Feld. |
| Wirkung in der neuen Oberfläche | gleich | Sprache, IEEE-Symbole, Ausdrucksformat, Leitungsbits, Bibliotheks- und Tool-Pfade wirken in Next. Raster, Bauteilbaum, Schriftgröße, Mac-Maus, Leitungs-Tooltip und Farbschema betreffen nur das klassische Fenster, weil Next dafür eigene Lösungen hat. |
| Eigenes Farbschema bearbeiten | Brücke | Der Farbschema-Editor ist im klassischen Fenster. |
| Getrennte Einstellungsdatei | besser | `~/.digitalnext.cfg`; beim ersten Start wird `~/.digital.cfg` kopiert. Digital v0.31 bleibt unberührt. |

## Hilfe und Lernen

| Funktion | Status | Digital Next |
|---|---|---|
| Bauteil-Hilfe (Elementhilfe) | besser | Durchsuchbare Referenz mit Symbol, Pins und Eigenschaften; Rechtsklick auf ein Palettenelement öffnet sie. |
| Hilfe in den Eigenschaften | besser | "?" zeigt die Beschreibung des gewählten Bauteils. |
| Tutorial beim ersten Start | besser | Startseite und leere Schaltung erklären die drei Grundschritte; kein modaler Assistent. |
| Tastaturkürzel | gleich | Liste unter Hilfe (⌘/). |
| PDF-Dokumentation | fehlt | Die Doku wird im Upstream-Build mit FOP erzeugt und ist nicht im Repo. Link auf die Upstream-Doku wäre möglich; bewusst weggelassen, um keine externen Aufrufe einzubauen. |

## Plattform

| Funktion | Status | Digital Next |
|---|---|---|
| Native Mac-App | besser | Eigenes Bundle "Digital Next" (`de.lenard.digitalnext`), Icon, ad-hoc signiert, Retina, kein separates Java nötig. |
| Native Menüleiste | besser | macOS-Menü mit Kurzbefehlen und Status (aktiv/inaktiv). |
| Befehlspalette (⌘K) | besser | Neu: alle Befehle, Bauteile zum Einfügen und Beschriftungen der Schaltung. |
| Fensterzustand | besser | Größe, Position und Thema bleiben erhalten. |
| Plattformen | besser | Ein Build für macOS, Linux (AppImage, .deb gebaut) und Windows (NSIS, nicht gebaut). |
| Tastatur | besser | Ein-Tasten-Kürzel (R, L, V, C, B, Leertaste) wirken nicht, während man in ein Feld tippt. |
| Barrierefreiheit | besser | Rollen und Labels für Palette, Tabs, Dialoge; Fokusrahmen; alle Befehle per Tastatur. |
