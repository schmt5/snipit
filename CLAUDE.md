# Vierpunkt

2D-Sniper-Spiel im Browser. Man zielt mit einer Gewehrattrappe auf den Bildschirm. Die Laptop-Kamera erkennt vier farbige Kugeln daran, und das Programm berechnet, wohin der Lauf zeigt. Abzug ist die linke Taste einer Funkmaus am Griff. «Vierpunkt» ist ein Arbeitstitel.

## Stand

1. **Erkennung:** gebaut. Mit echter Kamera und echten Kugeln noch nicht gemessen.
2. **Zielen:** offen. Kalibrierung, Fadenkreuz, Mausklick auf Zielscheiben.
3. **Spiel:** bewusst nur der Kern, mit der Maus spielbar: Insel, eine stehende Zielperson, Zielfernrohr, Schuss mit Rückstoss und Ton, Nahaufnahme mit eigener Reaktion je Trefferstelle, Flucht nach einer Verletzung. Zuerst muss sich Zielen und Schiessen gut anfühlen. Missionen, weitere Personen, Punkte und Level kommen erst, wenn der Nutzer sie will. Die Attrappe ist noch nicht angeschlossen.
4. **Handy:** Zielen mit dem Gyroskop eines Android-Handys gebaut. Mit echtem Handy noch nicht gemessen. Das Ergebnis entscheidet, ob die Attrappe mit Kugeln überhaupt gebaut wird.

## Befehle

- `npm run dev`: Entwicklungsserver
- `npm run dev:handy`: Entwicklungsserver für das Handy, mit HTTPS auf Port 5174 und im WLAN erreichbar
- `npm test`: Tests, `npm run test:watch` für laufende Tests
- `npm run lint`: Oxlint
- `npm run build`: Typprüfung und Build

## Aufbau

- `src/rig/`: die vier Kugeln, ihre Masse und die Projektion ins Kamerabild
- `src/detection/`: Farbsuche, Kugelerkennung, Bildrate und Zittern. Reine Funktionen ohne DOM und Canvas
- `src/camera/`: Quellen (Kamera, Aufnahme, Simulation), Web Worker, Vorschau. `tracker.ts` verbindet alles
- `src/ui/`: React-Oberfläche der Erkennung
- `src/guide/`: Bauanleitung der Attrappe, eigene Seite unter `/anleitung/` (Einstieg `anleitung/index.html`)
- `src/game/`: Spiel ohne React. `game.ts` rechnet, `island.ts` beschreibt Gelände und Plätze, `person.ts` Haltung und Trefferstellen der Zielperson, `falls.ts` die Reaktionen als Schlüsselbilder aus Gelenkwinkeln, `gait.ts` den Gang auf der Flucht, `blood.ts` die Tropfen, `breath.ts` das Atemanhalten, `aimSource.ts` macht aus der Maus einen Zielpunkt, `draw.ts` und `drawIsland.ts` zeichnen nur, `sound.ts` berechnet die Töne, `runner.ts` verbindet alles
- `src/play/`: React-Oberfläche des Spiels, eigene Seite unter `/spiel/` (Einstieg `spiel/index.html`).
- `src/phone/`: Handy als Fernbedienung. `/handy/` läuft auf dem Handy: `remote.ts` liest die Sensoren, `orientation.ts` macht daraus eine Richtung. `phoneAim.ts` macht auf dem Laptop daraus einen Zielpunkt. `/handy/test.html` ist die Testseite mit Messwerten (`src/phone/test/`)

Ablauf mit dem Handy: Sensoren → `OrientationFilter` → `link.ts` → `phoneRelay.ts` im Entwicklungsserver → `PhoneAim` → Spiel.

Ablauf der Erkennung: Quelle → `MediaStreamTrackProcessor` → Worker (`detectBalls`) → `Tracker` → Canvas und Messwerte. Der Worker schickt das ausgewertete Bild mit zurück, damit Markierungen und Bild zusammenpassen. Jedes `VideoFrame` muss geschlossen werden, sonst liefert die Kamera keine Bilder mehr.

## Entscheidungen

- Nur Chrome, nur der eingebaute Laptop-Bildschirm.
- Veröffentlicht wird später bei Cloudflare als statische Seiten aus `dist/`.
- Attrappe aus Holz mit Schulterstütze. Alle Baumasse stehen in `src/guide/plan.ts`, die Kugelabstände in `src/rig/geometry.ts`. Zeichnungen, Schablone und Texte rechnen damit.
- Die Bohrschablone muss im Massstab 1:1 drucken. Nach Änderungen an Schablone oder Druck-CSS ein PDF nachmessen.
- Das Holz wird grau statt schwarz gestrichen: Rohes Holz ist zu nah an Gelb, und Schwarz sähe einer echten Waffe ähnlicher.
- Kugel 3 ist gelb statt orange, weil Orange nahe am Hautton liegt.
- Alles läuft lokal, ohne Server. Keine Bibliotheken für Bildverarbeitung oder Spiel.
- Links und rechts gelten aus Sicht der Kamera. Die Vorschau ist nicht gespiegelt.
- Die Masse in `src/rig/geometry.ts` sind Zielwerte. Nach dem Bau die gemessenen Abstände verwenden, ohne die Bauanleitung zu verändern.
- Ein Szenario passt genau auf den Bildschirm. Ein erster Entwurf mit Stadtplatz, Auftrag und Merkmalen hat dem Nutzer nicht gefallen.
- Das Zielfernrohr sitzt fest in der Bildmitte, die Szene gleitet darunter durch. Der Schuss trifft genau die Mitte des Fadenkreuzes.
- Linke Maustaste schiesst, rechte schaltet das Zielfernrohr um. Das gilt auch für die Funkmaus an der Attrappe.
- Die Maus schwankt künstlich (`sway`), aber nur mit Zielfernrohr. Die Attrappe schwankt später von selbst. Die Stärke ist geschätzt und wird nach Messungen mit der Attrappe angepasst.
- Die Attrappe kommt als zweite `AimSource` ins Spiel. Im Zielfernrohr muss sie den Lauf feiner bewegen als ohne, wie `MouseAim`, sonst wird das Zittern mitvergrössert.
- Leertaste hält den Atem an und beruhigt `sway`, ausser Atem schwankt es stärker. Nur mit der Maus: Wer mit Handy oder Attrappe zielt, hält den eigenen Atem an.
- Nach einem Treffer folgt eine Nahaufnahme in Zeitlupe (`timeScale`, `closeup`), der Abzug überspringt sie. Kopf, Brust und Bauch sind tödlich. Arm und Bein verletzen nur (stehend gekrümmt oder kniend), der zweite Treffer ist immer tödlich. Jede Stelle hat eine eigene Reaktion, aus dem Knien eine andere als aus dem Stand. Etwas Blut ist gewünscht, aber nicht brutal.
- Verletzte fliehen ins Gebüsch ihres Platzes (`coverX`): mit verletztem Arm zügig, mit verletztem Bein humpelnd. Das Gebüsch hält Kugeln auf. Wer es erreicht, ist entkommen, und die nächste Person erscheint. Wegen der Flugzeit muss man vorhalten.
- Treffer und Zeichnung verwenden dieselbe Haltung (`poseOf`).
- Geplant für Schritt 2: Lage des Bildschirms im Raum berechnen statt nur die Ecken zuordnen, Zielposition von kurz vor dem Klick verwenden, Pointer Lock für die Maus.
- Das Handy verwendet `Gyroscope` und `RelativeOrientationSensor` zusammen: Chrome rundet die Lage auf 0.1 Grad, das ist etwa so breit wie ein Kopf im Spiel. Das Gyroskop liefert die feinen Bewegungen dazwischen.
- Im Zielfernrohr ist die Bewegung des Handys gedämpft, danach wandert das Fadenkreuz zurück zur Richtung des Handys. So ruhig, wie es ohne Dämpfung nötig wäre, hält niemand.
- Die Verbindung zum Handy läuft über den Entwicklungsserver und fehlt darum im Build. Für die Veröffentlichung braucht es eine Vermittlung, zum Beispiel einen Cloudflare Worker.
- Falls die Drift stört: Die Handykamera sucht vier Markierungen in den Bildschirmecken. Das ersetzt die Kugeln.

## Regeln

- Logik und Zeichnen sind getrennt. Treffer, Bewegung und Zielberechnung laufen ohne Canvas.
- Kamera, Zielberechnung und Spiel laufen ausserhalb von React. React ist nur für Menüs, Kalibrierung, Einstellungen und Messwerte da.
- Tests sind wiederholbar: fester Zeittakt, fester Startwert für Zufall.
- Texte in der Oberfläche auf Deutsch mit «ss» statt «ß», Code auf Englisch, Kommentare auf Deutsch.
