# Feature-Matrix: Digital v0.31 → Digital Next

Quelle der Zeilen: Menüs und Aktionen in `gui/Main.java` und `gui/components/CircuitComponent.java`, die Bauteil-Bibliothek in `draw/library/ElementLibrary.java`, die Einstellungen in `gui/Settings.java`, die Dialoge in `gui/components/**`, der Automaten-Editor in `fsm/gui` und die Hilfe-Texte in `src/main/resources/lang/lang_de.xml`.

Status:

- **gleich**: Funktion vorhanden, Verhalten wie im Original (meist derselbe Java-Code im Sidecar).
- **besser**: Funktion vorhanden und einfacher, schneller oder klarer. Der Grund steht in der Zeile.
- **Brücke**: Digital Next öffnet Digitals eigenes Fenster in einem getrennten Prozess (`ClassicWindow`).
- **fehlt**: nicht vorhanden. Der Grund steht in der Zeile.

Stand: 2026-12-06, zweite Runde (nach Nutzer-Feedback).

## Zusammenfassung

| Bereich | gleich | besser | Brücke | fehlt |
|---|---|---|---|---|
| Dateien | 7 | 8 | 0 | 0 |
| Bearbeiten | 12 | 18 | 0 | 0 |
| Ansicht | 5 | 6 | 0 | 0 |
| Simulation | 9 | 7 | 0 | 0 |
| Bauteile | 14 | 7 | 0 | 0 |
| Tests | 3 | 4 | 0 | 0 |
| Analyse, Synthese, Automaten | 7 | 7 | 0 | 0 |
| Export und HDL | 5 | 3 | 2 | 0 |
| Einstellungen | 3 | 3 | 0 | 0 |
| Hilfe und Lernen | 2 | 3 | 0 | 0 |
| Plattform | 0 | 7 | 0 | 0 |
| **Summe** | 67 | 73 | 2 | 0 |

Zwei Zeilen laufen noch über die Brücke (Toolchain/IDE-Integration, Remote-Port für den Assembler). Beide sind Anbindungen an externe Programme, nicht Teil der Schaltungsarbeit.

## Dateien

| Funktion (Original) | Status | Digital Next |
|---|---|---|
| Neu (⌘N) | besser | Neuer Tab statt neues Fenster. Leere Schaltung zeigt, wie man anfängt. |
| Öffnen (⌘O), auch `.fsm` und `.tru` | besser | Mehrfachauswahl, jede Datei in einem Tab, auch Automaten; Tabellen öffnen ihren Editor. |
| Zuletzt geöffnet | besser | Menü, Startseite mit Ordner, macOS-Dock-Liste. |
| Sichern (⌘S), Sichern unter (⇧⌘S) | gleich | Gleiches XML wie Digital (Byte-gleich, `CompatibilityTest`). |
| Ungesicherte Änderungen beim Schließen | besser | Pro Tab; auch unbenannte Schaltungen mit Inhalt fragen nach. |
| Automatisch sichern | besser | Neu: Schaltungen und Automaten mit Datei werden 1 Sekunde nach der letzten Änderung gesichert, auch beim Schließen ohne Rückfrage. Sofort, wenn das Fenster den Fokus verliert. Schreibt über eine Hilfsdatei, sodass ein Absturz keine halbe Datei hinterlässt. Überschreibt keine Datei, die ein anderes Programm geändert oder gelöscht hat. Nicht bei unbenannten Dateien, mitgelieferten Beispielen und während der Simulation. Ablage → "Automatisch sichern" schaltet es ab. |
| Zurück zur geöffneten Version | besser | Neu: Ablage → "Zurück zur geöffneten Version" holt die Schaltung oder den Automaten so zurück, wie die Datei beim Öffnen war. Widerrufen bringt die Änderungen zurück. |
| `.dig` per Doppelklick im Finder | gleich | Dateizuordnung im App-Bundle. |
| Datei auf das Fenster ziehen | besser | Neu. |
| Datei extern geändert | besser | Neu: Tab lädt die Datei neu, wenn sie keine ungesicherten Änderungen hat. |
| Unterschaltung geändert und gesichert | gleich | Andere Tabs zeigen sofort die neue Version. |
| Neue eingebettete Schaltung | gleich | Neue Schaltung im Ordner, per Doppelklick öffnen. |
| ZIP-Export mit allen Unterschaltungen | gleich | Ablage → Exportieren → ZIP, Digitals Code. |
| Bibliothek neu laden | gleich | Darstellung → Bauteile aus dem Ordner neu laden. |
| Öffnen in neuem Fenster | gleich | Tabs ersetzen Fenster. |

## Bearbeiten

| Funktion | Status | Digital Next |
|---|---|---|
| Bauteil einfügen | besser | Palette mit Symbolen und Suche, "Zuletzt verwendet", ⌘K. |
| Bauteil platzieren | besser | Klick oder Ziehen aus der Palette, Vorschau rastet ein, ⌥-Klick setzt mehrere. |
| Zuletzt eingefügtes Bauteil (L) | gleich | |
| Leitung zeichnen | besser | Von einem Pin ziehen ergibt eine rechtwinklige Leitung; Klicken setzt Ecken wie in Digital. Mögliche Ziele werden grün markiert. |
| Abzweigung von einer Leitung | besser | Auf einer Leitung ziehen beginnt eine Abzweigung im rechten Winkel; der Verbindungspunkt erscheint. In Digital nur über einen Klick ins Leere. |
| Leitung verschieben | gleich | Leitung anklicken (auswählen), dann ziehen; oder ⌥-Ziehen. |
| Leitung automatisch beim Einfügen (Pin an Pin) | gleich | Gleiche Regel wie Digital. |
| Auswahl per Rechteck | gleich | ⇧ ergänzt. |
| Mehrfachauswahl einzelner Objekte | besser | ⇧/⌘-Klick. |
| Verschieben | besser | Ziehen auf dem Bauteil, auch bei kleinen Bauteilen (Konstante, Masse) und weit herausgezoomt. Angeschlossene Leitungsenden gehen mit. Pfeiltasten verschieben. Mauszeiger zeigt vorher, ob Ziehen verschiebt oder eine Leitung zeichnet. |
| Drehen (R) | gleich | |
| Löschen (⌫/Entf) | gleich | |
| Ausschneiden, Kopieren, Einsetzen | gleich | Gleiches Zwischenablage-Format wie Digital, in beide Richtungen. |
| Duplizieren (⌘D) | besser | Neu. |
| Widerrufen, Wiederholen (⌘Z, ⇧⌘Z) | besser | Statusleiste nennt den Schritt; in Textfeldern wirkt ⌘Z auf den Text. |
| Kontextmenü | besser | Natives Menü: Drehen, Duplizieren, Kopieren, Löschen, Unterschaltung öffnen, Hilfe. |
| Eigenschaften bearbeiten | besser | Spalte rechts, sofort wirksam, widerrufbar; Tab springt zum nächsten Feld. |
| Schaltungseinstellungen | besser | Gleiche Spalte, mit Vorschau des Bauteil-Symbols, das Breite, Farbe und Form zeigen. |
| Unterschaltung öffnen | gleich | Doppelklick oder Knopf. |
| Suchen (⌘F) | besser | Befehlspalette findet Beschriftungen und wählt das Bauteil aus. |
| Eingänge/Ausgänge/Messwerte sortieren | besser | Liste mit Ziehen oder ⌥↑/⌥↓, Erklärung, wozu die Reihenfolge dient. |
| Eingänge übernehmen (Defaults) | besser | Simulationsleiste → Mehr; stoppt und übernimmt in einem Undo-Schritt. |
| Dioden/FG-FETs zurücksetzen | gleich | Bearbeiten → Spezial. |
| Ein- und Ausgänge benennen | gleich | Bearbeiten → Spezial. |
| Verhalten fixierenden Testfall erstellen | besser | Während der Simulation Zeilen aufnehmen, dann Testfall-Bauteil platzieren; kein eigenes Fenster. |
| IO-Präfix anfügen/entfernen | besser | Wirkt auf die Auswahl oder alle Ein- und Ausgänge. |
| Pinnummern vergeben (Wizard) | besser | Modus auf der Fläche mit Hinweisleiste und nächster Nummer; Esc beendet. |
| Pinnummern entfernen, Spannungsversorgung ergänzen | besser | Spannungsversorgung folgt dem Zeiger wie eingefügte Teile. |
| Einfügen in neues Fenster | gleich | Neuer Tab, dann Einsetzen. |
| Gesperrte Schaltung | gleich | |

## Ansicht

| Funktion | Status | Digital Next |
|---|---|---|
| Zoom, ganze Schaltung | besser | ⌘0 alles, ⌘1 Originalgröße, ⌘-Scrollen/Pinch um den Zeiger. |
| Verschieben der Ansicht | besser | Zwei-Finger-Scrollen, Leertaste + Ziehen, mittlere Maustaste. |
| Raster | gleich | Einstellung "Raster" schaltet es ab. |
| Präsentationsmodus | gleich | ⇧⌘P. |
| Bauteilbaum | besser | Palette immer da und durchsuchbar. |
| Gespeicherte Ansichten (Strg+0…9) | gleich | ⌥⌘1–9 speichert in die Datei (gleiche Attribute "view1"…), 1–9 ruft auf. |
| Hilfe zur aktuellen Schaltung | gleich | Beschreibung in den Schaltungseinstellungen. |
| Fenster-Menü | gleich | macOS-Fenstermenü, Tabs. |
| Dunkelmodus | besser | Eigene dunkle Palette, folgt dem System oder dem Menü. |
| Farbschemata (Standard, dunkel, farbenblind, eigenes) | besser | Wirken in Next; eigenes Schema mit Farbwählern je Farbe. |
| Unterschaltungen | besser | Neutrale Füllfarbe aus dem Design statt Gelb, solange die Schaltung Digitals Standardfarbe nutzt. |

## Simulation

| Funktion | Status | Digital Next |
|---|---|---|
| Starten/stoppen | besser | Ein Knopf, Leertaste; Modus sichtbar, Bearbeiten sichtbar gesperrt. |
| Gatterschrittmodus, Schritt (V) | gleich | |
| Run to Break (B) | gleich | |
| Takt umschalten (C) | gleich | |
| Echtzeittakt | gleich | |
| Eingänge klicken, Taster halten | gleich | |
| Mehrbit-Eingang setzen | besser | Feld am Eingang statt Fenster. |
| Drehgeber, DIP-Schalter, Schalter | gleich | |
| Tasten an Taster binden | gleich | |
| Messwertetabelle, Messwertegraph | besser | Panel unter der Fläche. |
| Fehler (Kurzschluss, Oszillation) | besser | Leiste über der Fläche, betroffene Teile rot. |
| Programm beim Start laden | gleich | "Programmspeicher beim Start laden" wirkt. |
| RAM-Inhalt ansehen | besser | Klick auf einen RAM öffnet eine Speicheransicht, die live mitläuft. |
| Animiertes GIF | besser | Simulationsleiste → Mehr → "Als GIF aufnehmen", ein Bild pro Schritt, Zähler in der Leiste. |
| Elemente, die die Schaltung ändern (Sicherung) | gleich | |
| Simulationsaktionen gesammelt | besser | Seltene Aktionen im Menü "Mehr", die Leiste bleibt ruhig. |

## Bauteile

| Gruppe | Status | Digital Next |
|---|---|---|
| Logisch | gleich | |
| IO | gleich | |
| Getriggerter Messwertegraph | besser | Zeitdiagramm im Panel "Anzeigen". |
| Anzeigen (LED, 7/16-Segment, Glühbirne) | gleich | |
| LED-Matrix | besser | Panel "Anzeigen" statt eigenem Fenster. |
| Mechanik | gleich | |
| Terminal | besser | Panel "Terminal". |
| Tastatur | besser | Eingabefeld im Panel, wartende Zeichen sichtbar. |
| Telnet, MIDI | gleich | |
| VGA-Monitor | besser | Bild im Panel "Anzeigen". |
| Leitungen | gleich | |
| Plexer | gleich | |
| Flip-Flops | gleich | |
| Speicher | gleich | |
| Speicherinhalt bearbeiten | gleich | Hex-Wörter im Textfeld. |
| Grafikkarte | besser | Bild im Panel "Anzeigen". |
| Arithmetik | gleich | |
| Schalter | gleich | |
| Sonstiges | gleich | |
| Eigene Bauteile (Unterschaltungen) | gleich | |
| Kleine Bauteile (Konstante, Masse, VDD) | besser | Körper umfasst den Text, damit sie greifbar sind. |

## Tests

| Funktion | Status | Digital Next |
|---|---|---|
| Tests ausführen | besser | ⌘T, Panel mit Fehlerzeilen zuerst und "erwartet X". |
| Testfall-Editor | gleich | Code-Feld in den Eigenschaften. |
| Alle Tests in einem Ordner | besser | ⇧⌘T, Ergebnisliste, Klick öffnet die Datei. |
| Testzeile mit Erwartung | besser | Erwartet und gefunden nebeneinander. |
| Große Tests | gleich | |
| Testfälle in Unterschaltungen | gleich | |
| Testfall aus Verhalten | besser | Siehe Bearbeiten. |

## Analyse, Synthese, Automaten

| Funktion | Status | Digital Next |
|---|---|---|
| Analyse → Wahrheitstabelle | besser | Tabelle, Ausdrücke und KV-Diagramm in einem Blatt. |
| Wahrheitstabelle bearbeiten | besser | Klick oder 0/1/x tippen, Spalte füllen, Namen per Doppelklick; Ausdrücke und KV folgen sofort. |
| Neue Wahrheitstabelle, `.tru` laden und sichern | besser | ⌥⌘T. |
| Minimierte Ausdrücke | gleich | |
| KV-Diagramm | besser | Überdeckungen farbig. |
| Schaltung erzeugen (normal, NAND, NOR, 2/3 Eingänge) | gleich | |
| Mit JK-Flip-Flops, mit LUTs | gleich | |
| Ausdruck → Schaltung | besser | Feld im Blatt (⌥⌘E), Hilfe zu Operatoren. |
| Endlicher Automat (FSM-Editor) | besser | Eigener Editor in einem Tab: "Zustand hinzufügen" oder Doppelklick setzt Zustand, vom Rand ziehen verbindet, Eigenschaften rechts, Undo, `.fsm` laden und sichern, Wahrheitstabelle und Schaltung daraus. Digitals Editor ordnete Zustände per Kräftesimulation; hier bleiben sie, wo man sie hinlegt. |
| Schaltungsstatistik | gleich | |
| Maximale Pfadlänge | gleich | |
| Geschwindigkeitstest | gleich | |
| Große Tabellen | besser | Bei zu vielen Variablen bleibt die Tabelle sichtbar. |
| Tabellen-Exporte (CSV, LaTeX, Hex, Testfall, `.tru`) | gleich | Knopf "Exportieren" im Tabellenblatt, Digitals Formatierer. CUPL/ATF15xx-Export gehört zur Toolchain (Brücke). |

## Export und HDL

| Funktion | Status | Digital Next |
|---|---|---|
| SVG | gleich | Digitals Exporter. |
| SVG-Einstellungen | besser | Blatt mit Beschreibung; eigene Datei `~/.digitalnext-svg.cfg`. |
| PNG klein/groß | gleich | |
| Animiertes GIF | besser | Siehe Simulation. |
| VHDL | gleich | |
| Verilog | gleich | |
| ZIP | besser | Ein Schritt aus dem Export-Menü. |
| Kommandozeile (`CLI test`, `svg`, `stats`) | gleich | Im gebündelten Jar. |
| Toolchain/IDE-Integration (BASYS3 …) | Brücke | Bedient externe Programme; Ablage → "Im klassischen Digital öffnen". |
| Remote-Port (Assembler-Anbindung) | Brücke | Für Digitals Assembler-Werkzeug; im klassischen Fenster. |

## Einstellungen

| Funktion | Status | Digital Next |
|---|---|---|
| Alle 23 Einstellungen | gleich | Blatt "Einstellungen" (⌘,) mit Beschreibung. |
| Wirkung | gleich | Sprache, IEEE-Symbole, Ausdrucksformat, Leitungsbits, Raster, Schriftgröße, Farbschema, Pfade wirken. Bauteilbaum, Mac-Maus und Leitungs-Tooltip ersetzt Next durch Palette, native Gesten und Hervorhebung. |
| Eigenes Farbschema bearbeiten | besser | Farbwähler je Farbe statt eigenem Dialog. |
| Getrennte Einstellungsdateien | besser | `~/.digitalnext.cfg`, `~/.digitalnext-svg.cfg`; Digital v0.31 bleibt unberührt. |
| Sprache | besser | Oberfläche folgt der Sprache (Deutsch, Englisch). |
| Schriftgröße | gleich | |

## Hilfe und Lernen

| Funktion | Status | Digital Next |
|---|---|---|
| Bauteil-Hilfe | besser | Durchsuchbare Referenz, Rechtsklick in der Palette. |
| Hilfe in den Eigenschaften | besser | "?" am Bauteil. |
| Tutorial | besser | Startseite und leere Schaltung erklären die Grundschritte. |
| Tastaturkürzel | gleich | ⌘/. |
| PDF-Handbuch | gleich | Hilfe → Handbuch; das PDF entsteht im Build aus Digitals `DocuTest`. |

## Plattform

| Funktion | Status | Digital Next |
|---|---|---|
| Native Mac-App | besser | "Digital Next", `de.lenard.digitalnext`, Icon, ad-hoc signiert, Java gebündelt. |
| Native Menüleiste | besser | Mit Kurzbefehlen und Zustand. |
| Befehlspalette (⌘K) | besser | Befehle, Bauteile, Beschriftungen. |
| Fensterzustand | besser | Größe, Position, Thema bleiben. |
| Plattformen | besser | macOS; Linux (AppImage, .deb) und Windows (Ein-Klick-Installer) gebaut; CI installiert und startet jedes Paket. |
| Updates | besser | Sucht beim Start nach neuen Versionen. Windows und AppImage laden und installieren sie selbst, macOS und .deb bieten den Download an. |
| Tastatur | besser | Alle Kürzel in der Oberfläche; Ein-Tasten-Kürzel nicht in Textfeldern; ⌘A/C/V/Z in Feldern wirken auf den Text. |
| Barrierefreiheit | besser | Rollen, Labels, Fokusrahmen, Tab-Reihenfolge ohne die lange Bauteilliste. |
