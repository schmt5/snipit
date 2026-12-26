# Vierpunkt

2D-Schiessspiel im Browser mit einem Gewehr aus dem Ersten Weltkrieg. Man zielt mit der Maus, mit einem Android-Handy oder später mit einer Gewehrattrappe vor der Laptop-Kamera. Zurzeit gibt es:

- `/spiel/`: Gefecht gegen fünf Gegner in einem Lager am Fluss
- `/handy/test.html`: Schiessstand für das Handy, mit Messwerten
- `/`: die Kugelerkennung für die Attrappe
- `/anleitung/`: die Bauanleitung für die Attrappe

```bash
npm install
npm run dev
```

Danach die angezeigte Adresse in Chrome öffnen. Ohne Kamera lässt sich die Erkennung mit «Simulation» ausprobieren.

## Mit dem Handy spielen

1. `npm run dev:handy` starten und auf dem Laptop `https://localhost:5174/spiel/` öffnen. Der Server ist im WLAN für alle Geräte erreichbar, solange er läuft.
2. «Mit dem Handy zielen» aufklappen und den QR-Code mit dem Android-Handy scannen. Beide Geräte müssen im selben WLAN sein.
3. Chrome warnt auf beiden Geräten vor dem selbst ausgestellten Zertifikat: «Erweitert» und dann weiter zur Seite.
4. Auf dem Handy «Start» drücken und die Kamera erlauben. Die Bilder bleiben auf dem Handy.
5. Das Handy quer halten, etwa 60 cm vor dem Laptop. In den Ecken des Spiels erscheinen vier Farbpunkte. Sobald die Kamera alle sieht, folgt das Gewehr dem Handy.

Links auf dem Handy zielt man über Kimme und Korn und geht mit «Ducken» in Deckung, rechts schiesst man. Zum Ducken geht auch die Leertaste am Laptop. Danach lädt das Gewehr von selbst nach.

Aufbau, Entscheidungen und Regeln stehen in [CLAUDE.md](CLAUDE.md).
