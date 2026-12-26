# Vierpunkt

2D-Sniper-Spiel im Browser. Man zielt mit dem Handy auf den Bildschirm oder später mit einer Gewehrattrappe. Beim Handy misst das Gyroskop die Drehung, und seine Kamera erkennt vier Farbpunkte in den Ecken des Spiels. Bei der Attrappe erkennt die Laptop-Kamera vier farbige Kugeln daran, Abzug ist die linke Taste einer Funkmaus am Griff. «Vierpunkt» ist ein Arbeitstitel.

## Stand

1. **Erkennung:** gebaut. Mit echter Kamera und echten Kugeln noch nicht gemessen.
2. **Zielen:** offen. Kalibrierung, Fadenkreuz, Mausklick auf Zielscheiben.
3. **Spiel:** bewusst nur der Kern, mit der Maus spielbar: Flusstal mit Lager, eine ruhig umhergehende Zielperson, Feldstecher zum Absuchen, Zielfernrohr, Schuss mit Rückstoss und Ton, Nahaufnahme mit eigener Reaktion je Trefferstelle, Flucht nach einer Verletzung oder einem nahen Schuss, Aufmerksamkeit bis zur Entdeckung. Zuerst muss sich Zielen und Schiessen gut anfühlen. Missionen, weitere Personen und Level kommen erst, wenn der Nutzer sie will. Die Attrappe ist noch nicht angeschlossen.
4. **Handy:** Das ganze Spiel lässt sich mit einem Android-Handy spielen, mit Gyroskop und Farbpunkten. Geprüft nur mit einem simulierten Handy samt simulierter Kamera, mit einem echten noch nicht. Das Ergebnis entscheidet, ob die Attrappe mit Kugeln überhaupt gebaut wird.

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
- `src/game/`: Spiel ohne React. `game.ts` rechnet, `terrain.ts` beschreibt Gelände und Plätze, `scenery.ts` stellt daraus die Landschaft zusammen und kennt den Untergrund für Einschläge, `plants.ts` und `buildings.ts` bauen Pflanzen und Gebäude aus Formen (`pen.ts`, `shapes.ts`), `person.ts` Haltung und Trefferstellen der Zielperson, `falls.ts` die Reaktionen als Schlüsselbilder aus Gelenkwinkeln, `gait.ts` den Gang beim ruhigen Gehen und auf der Flucht, `stroll.ts` das Umhergehen mit Pausen, `blood.ts` die Tropfen, `ballistics.ts` Distanz, Flugzeit und Fall der Kugel, `breath.ts` das Atemanhalten, `aimSource.ts` macht aus der Maus einen Zielpunkt, `drawStatus.ts` die Anzeige, `draw.ts`, `drawPerson.ts` und `drawTerrain.ts` zeichnen nur, `sound.ts` berechnet die Töne, `runner.ts` verbindet alles
- `src/play/`: React-Oberfläche des Spiels, eigene Seite unter `/spiel/` (Einstieg `spiel/index.html`).
- `src/phone/`: Handy als Fernbedienung. `/handy/test.html` ist die Testseite mit Messwerten (`src/phone/test/`)
  - Auf dem Handy (`/handy/`): `remote.ts` verbindet alles, `orientation.ts` macht aus den Sensoren eine Richtung, `markerCamera.ts` öffnet die Rückkamera, `findMarkers.ts` sucht darin die Farbpunkte (im Worker), `frameClock.ts` schätzt den Zeitpunkt der Aufnahme, `exposure.ts` sucht die Belichtung
  - Auf dem Laptop: `phoneAim.ts` macht aus den Nachrichten einen Zielpunkt, `pointer.ts` verbindet dafür Gyroskop und Farbpunkte, `estimate.ts` ist der Filter dazu, `sighting.ts` die Perspektive, `markers.ts` und `drawMarkers.ts` die Farbpunkte selbst
  - `testCamera.ts` ist eine künstliche Handykamera für Tests

Ablauf mit dem Handy: Sensoren → `OrientationFilter` und Kamera → Worker (`findMarkers`) → `link.ts` → `phoneRelay.ts` im Entwicklungsserver → `PhoneAim` (`Pointer`) → Spiel.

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
- Das Gelände ist nie ganz zu sehen: Man sucht es mit dem Feldstecher ab (`BINOCULAR_ZOOM`, 2-fach) und wechselt zum Schiessen ins Zielfernrohr (`SCOPE_ZOOM`, 6-fach). Mit dem Feldstecher kann man nicht schiessen. Ein erster Entwurf mit Stadtplatz, Auftrag und Merkmalen hat dem Nutzer nicht gefallen.
- Die Landschaft wird mit Canvas gezeichnet, nicht als Bilddatei: Bei 6-facher Vergrösserung müsste ein Bild etwa 18000 Pixel breit sein, um scharf zu bleiben. Stil: Zeichnung mit dunklen Umrissen und warmen, gedeckten Farben, nach einer Vorlage des Nutzers.
- Gezeichnet werden nur die Formen im sichtbaren Ausschnitt (`Frame`), das reicht für 120 Bilder pro Sekunde. Einschläge prüfen dieselben Formen (`surfaceAt`).
- Vor der Person steht nichts ausser dem Brückengeländer (`front`), weder wo sie umhergeht noch auf dem Fluchtweg, weil sie über die ganze Landschaft gezeichnet wird.
- Feldstecher und Zielfernrohr sitzen fest in der Bildmitte, die Szene gleitet darunter durch. `AIM_AREA` begrenzt, wohin man schauen kann, damit der Feldstecher nie über den Rand der Landschaft (`MARGIN`) hinaus zeigt. Der Schuss trifft auf 150 m genau die Mitte des Fadenkreuzes, weiter weg tiefer.
- Die Kugel fällt mit der Distanz (`ballistics.ts`), gewünscht vom Nutzer. Die Distanz ergibt sich aus der Körpergrösse (`personHeight`): vorne etwa 150 m, auf der Anhöhe etwa 330 m, dort fällt sie fast eine halbe Körpergrösse. Die Formeln sind echt, nur die Kugel ist etwas langsam. Die unteren Marken im Fadenkreuz gelten für 200, 250, 300 und 350 m. Bei Gegenständen zählt, wo sie stehen (`foot`). Die Distanz wird nicht angezeigt, man schätzt sie an der Grösse der Person: Eine Zahl im Feldstecher hat dem Nutzer nicht gefallen.
- Linke Maustaste schiesst, rechte wechselt zwischen Feldstecher und Zielfernrohr. Das gilt auch für die Funkmaus an der Attrappe.
- Die Maus schwankt künstlich (`sway`), aber nur mit Zielfernrohr. Die Attrappe schwankt später von selbst. Die Stärke ist geschätzt und wird nach Messungen mit der Attrappe angepasst.
- Die Attrappe kommt als zweite `AimSource` ins Spiel. Im Zielfernrohr muss sie den Lauf feiner bewegen als mit dem Feldstecher, wie `MouseAim`, sonst wird das Zittern mitvergrössert.
- Leertaste hält den Atem an und beruhigt `sway`, ausser Atem schwankt es stärker. Nur mit der Maus: Wer mit Handy oder Attrappe zielt, hält den eigenen Atem an.
- Nach einem Treffer folgt eine Nahaufnahme in Zeitlupe (`timeScale`, `closeup`), der Abzug überspringt sie. Nur der Kopf ist tödlich, das will der Nutzer so. Alles andere verletzt nur, auch beim zweiten und dritten Treffer. Jede Stelle hat eine eigene Reaktion, aus dem Knien eine andere als aus dem Stand. Etwas Blut ist gewünscht, aber nicht brutal.
- Die Zielperson geht ruhig um ihren Platz herum (`stroll.ts`): ein paar Schritte, stehen bleiben, sich umschauen, weitergehen. In der Pause trifft man ohne Vorhalt, im Gehen nur mit Vorhalt. Zum Gebüsch hin geht sie nur gut eine halbe Körpergrösse, sonst bliebe nach einem Treffer am Arm zu wenig Zeit für einen zweiten Schuss. Pausen und Umkreis (`stroll.ts`) sowie Tempo (`GAIT_SPEED.walk`) sind geschätzt und werden nach dem Test mit dem Handy angepasst.
- Verletzte fliehen ins Gebüsch ihres Platzes (`coverX`): mit verletztem Arm zügig, nach einem Treffer in Brust oder Bauch gebückt und langsamer, mit verletztem Bein humpelnd. Das Gebüsch hält Kugeln auf. Wer es erreicht, ist entkommen, und die Runde ist verloren. Wegen der Flugzeit muss man vorhalten.
- Aufmerksamkeit (`attention`) steigt nur, solange eine alarmierte Person lebt, also verletzt oder erschrocken ist, und füllt sich ganz, sobald sie entkommt (`ALARM_SECONDS`): Eine einzige Flucht beendet die Runde, das will der Nutzer so. Ein sofort tödlicher Treffer und weite Fehlschüsse kosten nichts. Ist sie voll, ist man entdeckt und die Runde vorbei, gezählt werden die Ausgeschalteten. Schusslärm als Mechanik wollte der Nutzer nicht. Die Werte sind geschätzt, vor dem Entkommen soll eine einzelne Person nie bis zur Entdeckung reichen.
- Ein Einschlag nahe an der Person (`SCARE_DISTANCE`) erschreckt sie, sie rennt unverletzt und schneller ins Gebüsch (`sprint`).
- Treffer und Zeichnung verwenden dieselbe Haltung (`poseOf`).
- Die Zielperson ist ein Soldat im Stil der Landschaft. Sie trägt kein Gewehr, das hat dem Nutzer nicht gefallen.
- Geplant für Schritt 2: Lage des Bildschirms im Raum berechnen statt nur die Ecken zuordnen, Zielposition von kurz vor dem Klick verwenden, Pointer Lock für die Maus.
- Das Handy verwendet `Gyroscope` und `RelativeOrientationSensor` zusammen: Chrome rundet die Lage auf 0.1 Grad, das ist etwa so breit wie ein Kopf im Spiel. Das Gyroskop liefert die feinen Bewegungen dazwischen.
- Das Handy wird quer gehalten wie beim Fotografieren. Gezielt wird mit der Achse der Rückkamera, nicht mit der Oberkante: Flach gehalten sieht die Kamera den Boden. Quer sind ab etwa 50 cm immer alle vier Punkte im Bild, hochkant nicht.
- Die Farbpunkte braucht es nicht nur gegen die Drift: Verschiebt sich die Hand um 4 cm, ohne sich zu drehen, zeigt das Handy 200 Einheiten daneben, und das Gyroskop merkt nichts. Aus den vier Punkten ergibt sich, wohin die Kamera schaut, ohne Abstand oder Brennweite zu kennen.
- Das Gyroskop wirkt sofort, die Kamera verspätet. Der Filter in `pointer.ts` lernt laufend, wie beides zusammenhängt: wie stark eine Drehung den Zielpunkt verschiebt, wie die Hand liegt und wie stark das Kamerabild nachhinkt. Letzteres ist nötig, weil viele Handys das Bild stabilisieren und sich das in Chrome nicht abschalten lässt.
- Der Nullpunkt des Gyroskops wird nachgeführt (`FAR`, `LOST` in `pointer.ts`), sonst wird das Zielen in langen Partien durch die Drift ungenau. Bei schnellen Schwenks verwischt das Kamerabild, und die Farbpunkte fehlen kurz. Das schadet nicht, weil das Gyroskop jede Drehung kennt.
- Farbpunkte haben einen schwarzen Hof und sind nicht ganz hell, sonst werden sie im dunklen Zimmer auf dem Kamerabild weiss. Ihre Farbbereiche sind mit `exposure.ts` und falschem Weissabgleich abgestimmt. Vor einer Änderung `findMarkers.test.ts` lesen.
- Ein farbiger Gegenstand kann einen fehlenden Farbpunkt ersetzen. Darum müssen auch die Grösse der Punkte und die rechten Winkel zur Perspektive passen (`screenError`).
- «Zentrieren» gibt es nur noch als Ausweg, wenn die Kamera gesperrt ist oder die Farbpunkte nicht findet.
- Im Zielfernrohr ist die Bewegung des Handys gedämpft, danach wandert das Fadenkreuz zurück zur Richtung des Handys. So ruhig, wie es ohne Dämpfung nötig wäre, hält niemand. Die Farbpunkte zählen dort nicht, sonst würde jede kleine Verschiebung der Hand das Fadenkreuz bewegen.
- Die Verbindung zum Handy läuft über den Entwicklungsserver und fehlt darum im Build. Für die Veröffentlichung braucht es eine Vermittlung, zum Beispiel einen Cloudflare Worker.

## Regeln

- Logik und Zeichnen sind getrennt. Treffer, Bewegung und Zielberechnung laufen ohne Canvas.
- Kamera, Zielberechnung und Spiel laufen ausserhalb von React. React ist nur für Menüs, Kalibrierung, Einstellungen und Messwerte da.
- Tests sind wiederholbar: fester Zeittakt, fester Startwert für Zufall.
- Texte in der Oberfläche auf Deutsch mit «ss» statt «ß», Code auf Englisch, Kommentare auf Deutsch.
