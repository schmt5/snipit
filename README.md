# Vierpunkt

2D-Sniper-Spiel im Browser, gesteuert mit einer Gewehrattrappe vor der Laptop-Kamera. Zurzeit gibt es die Kugelerkennung und unter `/anleitung/` die Bauanleitung für die Attrappe.

```bash
npm install
npm run dev
```

Danach die angezeigte Adresse in Chrome öffnen. Ohne Kamera lässt sich die Erkennung mit «Simulation» ausprobieren.

Zum Zielen mit dem Handy `npm run dev:handy` starten und `https://localhost:5174/handy/test.html` öffnen. Chrome warnt auf beiden Geräten vor dem selbst ausgestellten Zertifikat. Handy und Laptop müssen im selben WLAN sein. Der Server ist dort für alle Geräte erreichbar, solange er läuft.

Aufbau, Entscheidungen und Regeln stehen in [CLAUDE.md](CLAUDE.md).
