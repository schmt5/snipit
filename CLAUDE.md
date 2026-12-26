# Vierpunkt

2D-Schiessspiel im Browser mit einem Gewehr aus dem Ersten Weltkrieg. Man zielt mit dem Handy auf den Bildschirm oder später mit einer Gewehrattrappe. Beim Handy misst das Gyroskop die Drehung, und seine Kamera erkennt vier Farbpunkte in den Ecken des Spiels. Bei der Attrappe erkennt die Laptop-Kamera vier farbige Kugeln daran, Abzug ist die linke Taste einer Funkmaus am Griff. «Vierpunkt» ist ein Arbeitstitel.

## Stand

1. **Erkennung:** gebaut. Mit echter Kamera und echten Kugeln noch nicht gemessen.
2. **Zielen mit der Attrappe:** offen. Kalibrierung, Zielpunkt, Mausklick auf Zielscheiben.
3. **Spiel:** ein Gefecht, mit der Maus spielbar: Lager am Fluss, fünf Gegner auf 25 bis 45 m, die beim ersten Schuss in Deckung rennen und zurückschiessen, eigene Deckung und fünf Leben, Gewehr mit Kimme und Korn, ein Schuss, dann Nachladen, Nahaufnahme bei tödlichen Treffern. Missionen und Level kommen erst, wenn der Nutzer sie will. Die Attrappe ist noch nicht angeschlossen.
4. **Handy:** Das ganze Spiel lässt sich mit einem Android-Handy spielen, mit Gyroskop und Farbpunkten. Der Nutzer hat es mit einem echten Handy getestet: Die Steuerung funktioniert, und mit dem Gewehr macht es deutlich mehr Spass als mit dem früheren Zielfernrohr. Das Gefecht samt Ducken ist mit einem echten Handy noch nicht getestet. Das Ergebnis entscheidet, ob die Attrappe mit Kugeln überhaupt gebaut wird.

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
- `src/game/`: Spiel ohne React. `game.ts` rechnet, `terrain.ts` beschreibt Gelände und Plätze, `scenery.ts` stellt daraus die Landschaft zusammen und kennt den Untergrund für Einschläge, `plants.ts` und `buildings.ts` bauen Pflanzen und Gebäude aus Formen (`pen.ts`, `shapes.ts`), `person.ts` Haltung, Trefferstellen, Schaden und Gewehr eines Gegners, `guard.ts` seinen Kampf aus der Deckung, `falls.ts` die Reaktionen als Schlüsselbilder aus Gelenkwinkeln, `gait.ts` den Gang beim ruhigen Gehen und auf dem Weg zur Deckung, `stroll.ts` das Umhergehen mit Pausen, `blood.ts` die Tropfen, `ballistics.ts` Distanz und Flugzeit der Kugel, `view.ts` den Ausschnitt der Szene beim Zielen, `rifle.ts` das Gewehr als kleines 3D-Modell samt Nachladen, `breath.ts` das Atemanhalten, `aimSource.ts` macht aus der Maus einen Zielpunkt, `drawStatus.ts` die Anzeige, `draw.ts`, `drawPerson.ts`, `drawRifle.ts`, `drawParapet.ts` und `drawTerrain.ts` zeichnen nur, `sound.ts` berechnet die Töne, `runner.ts` verbindet alles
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
- Kein Sniper-Spiel mehr, sondern ein Gewehr aus dem Ersten Weltkrieg mit Kimme und Korn, gewünscht vom Nutzer nach dem Test mit dem Handy: Bei 6-facher Vergrösserung kam man mit derselben Bewegung kaum vom Fleck. Feldstecher und Zielfernrohr gibt es nicht mehr. Auch ein früherer Entwurf mit Stadtplatz, Auftrag und Merkmalen hat dem Nutzer nicht gefallen.
- Das Bild steht still, und die ganze Szene ist zu sehen. Das Gewehr zeigt dorthin, wohin das Handy zeigt. Beim Zielen vergrössert sich das Bild nur leicht (`AIM_ZOOM`, 1.5-fach) um die Stelle unter dem Korn. Nur nahe am Rand rückt der Ausschnitt nach (`EDGE` in `view.ts`).
- Ein Schuss, dann lädt das Gewehr von selbst nach (`RELOAD_SECONDS`, 2 Sekunden). Der Ablauf (`BOLT` in `rifle.ts`) gilt für Bild und Ton.
- Ohne zu zielen kann man auch schiessen, aber die Kugel streut (`HIP_SPREAD`). Mit Kimme und Korn trifft sie genau die Spitze des Korns.
- Die Landschaft wird mit Canvas gezeichnet, nicht als Bilddatei: So bleibt sie in jeder Grösse scharf, und Einschläge kennen die Formen. Stil: Zeichnung mit dunklen Umrissen und warmen, gedeckten Farben, nach einer Vorlage des Nutzers.
- Der stille Teil der Landschaft wird einmal auf eine Ebene gezeichnet und danach nur noch kopiert (`drawStill` in `drawTerrain.ts`). Ohne das dauert ein Bild etwa 150 ms, weil die ganze Szene zu sehen ist. Mit der Ebene reicht es für 120 Bilder pro Sekunde. Einschläge prüfen dieselben Formen (`surfaceAt`).
- Gegner und ihre Deckungen (`screens`) werden zusammen nach Tiefe sortiert gezeichnet (`depthOf`, `coverFoot`). Alles andere gehört zur stillen Landschaft und liegt immer hinter den Gegnern, darum darf dort nichts vor ihnen stehen.
- Die Distanz ergibt sich aus der Körpergrösse (`personHeight`): vorne etwa 25 m, hinten etwa 40 m. So nah fällt die Kugel nur wenige Zentimeter, darum fliegt sie gerade. Die Flugzeit ist kaum zu merken. Die Berge sind nur Hintergrund.
- Linke Maustaste schiesst, rechte hebt das Gewehr zum Zielen oder senkt es. Das gilt auch für die Funkmaus an der Attrappe.
- Die Maus schwankt künstlich (`sway`), aber nur beim Zielen. Die Attrappe schwankt später von selbst. Die Stärke ist geschätzt und wird nach Messungen mit der Attrappe angepasst.
- Die Attrappe kommt als weitere `AimSource` ins Spiel, neben Maus und Handy.
- Leertaste duckt, solange sie gedrückt ist, auf dem Handy die Taste «Ducken» (`duck`). In Deckung trifft einen nichts, man kann aber nicht schiessen, und das Gewehr wird abgesetzt. Nachgeladen wird trotzdem. Wer in Deckung schon auf «Zielen» drückt, kommt im Anschlag hoch.
- Umschalttaste hält den Atem an und beruhigt `sway`, ausser Atem schwankt es stärker. Nur mit der Maus: Wer mit Handy oder Attrappe zielt, hält den eigenen Atem an.
- Nur nach einem tödlichen Treffer folgt eine Nahaufnahme in Zeitlupe (`timeScale`, `closeup`), der Abzug überspringt sie. Das übrige Gefecht steht so lange still. Jede Stelle hat eine eigene Reaktion, aus dem Knien eine andere als aus dem Stand. Etwas Blut ist gewünscht, aber nicht brutal.
- Nur ein Kopftreffer tötet sofort, das will der Nutzer so. Alle anderen Treffer sammeln Schaden (`DAMAGE` in `person.ts`), und bei `MAX_DAMAGE` stirbt die Person: Brust oder Bauch beim zweiten Treffer, Beine beim dritten, Arme beim vierten, gemischt zusammengezählt. Der letzte Treffer bestimmt den Sturz (`drop`, `collapse`, `collapseLow`). Wie viel Leben bleibt, zeigt nach einem Treffer kurz ein Balken über dem Gegner.
- Bis zum ersten Schuss gehen die Gegner ruhig um ihren Platz herum (`stroll.ts`): ein paar Schritte, stehen bleiben, sich umschauen, weitergehen.
- Den ersten Schuss hören alle (`alarm`). Jeder rennt zu seiner eigenen Deckung (`coverX`), Verletzte langsamer. Dort duckt er sich, steht auf, zielt, schiesst einmal und duckt sich wieder (`guard.ts`). Geduckt ist er nicht zu treffen, beim Zielen sind Kopf und Brust frei. Verletzte kämpfen weiter, aber langsamer und ungenauer. Niemand flieht mehr, das will der Nutzer so.
- Es geht ums eigene Überleben, nicht mehr ums Entdecktwerden. Man erträgt fünf Treffer (`MAX_HEALTH`), nichts kommt zurück. Sind alle fünf Gegner tot, ist das Gefecht gewonnen. Der Nutzer wollte ein festes Gefecht statt Wellen.
- Damit das Gefecht fair bleibt, zielen höchstens drei Gegner gleichzeitig (`MAX_SHOOTERS`), sie zielen lange genug, um sich noch zu ducken (`AIM` in `guard.ts`), und wer gerade erst auftaucht, wird seltener getroffen (`SPOTTED_SECONDS`). Die Werte sind mit simulierten Spielern abgestimmt, die sich nur zum Nachladen ducken: Ein guter gewinnt fast immer, ein mittlerer etwa jedes vierte Mal. Vorher gewann der mittlere fast immer, das war dem Nutzer zu leicht.
- Treffer und Zeichnung verwenden dieselbe Haltung (`poseOf`).
- Die Gegner sind Soldaten im Stil der Landschaft. Ein Gewehr tragen sie erst, seit sie zurückschiessen (`gunOf`): auf dem Rücken, in den Händen oder im Anschlag. Im Anschlag sind Soldat und Gewehr von vorne zu sehen und zeigen auf den Spieler (`drawFrontHead`, `drawFrontGun`). Ein Schuss ist nur ein Aufblitzen an der Mündung (`drawFlash`). Die Kugel ist nicht zu sehen, das will der Nutzer so: Spuren, die seitlich aus dem Bild flogen, sahen falsch aus.
- Geplant für Schritt 2: Lage des Bildschirms im Raum berechnen statt nur die Ecken zuordnen, Zielposition von kurz vor dem Klick verwenden, Pointer Lock für die Maus.
- Das Handy verwendet `Gyroscope` und `RelativeOrientationSensor` zusammen: Chrome rundet die Lage auf 0.1 Grad, das ist etwa so breit wie ein Kopf im Spiel. Das Gyroskop liefert die feinen Bewegungen dazwischen.
- Das Handy wird quer gehalten wie beim Fotografieren. Gezielt wird mit der Achse der Rückkamera, nicht mit der Oberkante: Flach gehalten sieht die Kamera den Boden. Quer sind ab etwa 50 cm immer alle vier Punkte im Bild, hochkant nicht.
- Die Farbpunkte braucht es nicht nur gegen die Drift: Verschiebt sich die Hand um 4 cm, ohne sich zu drehen, zeigt das Handy 200 Einheiten daneben, und das Gyroskop merkt nichts. Aus den vier Punkten ergibt sich, wohin die Kamera schaut, ohne Abstand oder Brennweite zu kennen.
- Das Gyroskop wirkt sofort, die Kamera verspätet. Der Filter in `pointer.ts` lernt laufend, wie beides zusammenhängt: wie stark eine Drehung den Zielpunkt verschiebt, wie die Hand liegt und wie stark das Kamerabild nachhinkt. Letzteres ist nötig, weil viele Handys das Bild stabilisieren und sich das in Chrome nicht abschalten lässt.
- Der Nullpunkt des Gyroskops wird nachgeführt (`FAR`, `LOST` in `pointer.ts`), sonst wird das Zielen in langen Partien durch die Drift ungenau. Bei schnellen Schwenks verwischt das Kamerabild, und die Farbpunkte fehlen kurz. Das schadet nicht, weil das Gyroskop jede Drehung kennt.
- Farbpunkte haben einen schwarzen Hof und sind nicht ganz hell, sonst werden sie im dunklen Zimmer auf dem Kamerabild weiss. Ihre Farbbereiche sind mit `exposure.ts` und falschem Weissabgleich abgestimmt. Vor einer Änderung `findMarkers.test.ts` lesen.
- Ein farbiger Gegenstand kann einen fehlenden Farbpunkt ersetzen. Darum müssen auch die Grösse der Punkte und die rechten Winkel zur Perspektive passen (`screenError`).
- «Zentrieren» gibt es nur noch als Ausweg, wenn die Kamera gesperrt ist oder die Farbpunkte nicht findet.
- Drehungen des Handys wirken immer eins zu eins, auch beim Zielen. Eine Dämpfung braucht es bei 1.5-facher Vergrösserung nicht mehr. Abweichungen, die nur die Farbpunkte bemerken, gleicht `phoneAim.ts` weich aus, beim Zielen langsamer (`RETURN`, `RETURN_AIMING`), sonst wäre das Rauschen der Kamera zu sehen.
- Die Verbindung zum Handy läuft über den Entwicklungsserver und fehlt darum im Build. Für die Veröffentlichung braucht es eine Vermittlung, zum Beispiel einen Cloudflare Worker.

## Regeln

- Logik und Zeichnen sind getrennt. Treffer, Bewegung und Zielberechnung laufen ohne Canvas.
- Kamera, Zielberechnung und Spiel laufen ausserhalb von React. React ist nur für Menüs, Kalibrierung, Einstellungen und Messwerte da.
- Tests sind wiederholbar: fester Zeittakt, fester Startwert für Zufall.
- Texte in der Oberfläche auf Deutsch mit «ss» statt «ß», Code auf Englisch, Kommentare auf Deutsch.
