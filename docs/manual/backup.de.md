# Sichern und wiederherstellen

[English](backup.md) · **Deutsch**

DomusPagina sichert sich selbst, ohne zweiten Container und ohne anzuhalten. Du brauchst dafür einen eigenen Ordner und einmal das Notfallblatt.

## Den Ordner einrichten

Die Sicherungen liegen nicht im Ordner `data`, sondern in einem eigenen, am besten auf einer anderen Platte. Hänge ihn in der Compose-Datei als `/backup` ein:

```yaml
volumes:
  - ./data:/data
  - ./backup:/backup
```

Leg den Ordner als derselbe Benutzer an wie `data`. Mehr braucht es nicht, auch kein `chmod 777`. Danach `docker compose up -d`. Fehlt der Ordner oder darf DomusPagina nicht hineinschreiben, steht das unter **Werkbank → Sicherung**.

## Einschalten

1. Öffne **Werkbank → Sicherung** und drück auf **Notfallblatt herunterladen**. Dafür bestätigst du noch einmal, dass du es bist.
2. Druck das Blatt aus oder leg es an einen sicheren Ort, aber nicht auf dasselbe Gerät und nicht zu den Sicherungen. Darauf steht der Schlüssel. **Ohne ihn lässt sich keine Sicherung öffnen, wenn das Gerät kaputt ist.**

Danach entsteht gleich die erste Sicherung und wird zur Probe wiederhergestellt. Ab dann läuft jede Nacht um 02:00 Uhr eine. Es bleiben 7 tägliche, 4 wöchentliche und 3 monatliche. Uhrzeit und Anzahl änderst du auf derselben Seite.

![Die Seite Sicherung in der Werkbank](images/backup-de.png)

## Was drin ist

- **Konten, Rollen, Berechtigungen und alle Einstellungen,** auch die geheimen Einstellungen der Seiten.
- **Alle Seiten** mit ihren Fassungen und allem, was sie selbst gespeichert haben. SQLite-Datenbanken laufender Seiten werden über SQLite kopiert, egal wie die Datei heißt, damit die Kopie stimmig ist.

Nicht drin sind der Server-Schlüssel (er steht auf dem Notfallblatt), der Eingangsordner `inbox` und das technische Protokoll.

Jede Sicherung ist verschlüsselt. Die Seiten und der KI-Assistent kommen an die Sicherungen nicht heran.

## Ob sie taugt

Jeden Sonntag um 04:00 Uhr stellt DomusPagina die neueste Sicherung zur Probe wieder her und räumt danach auf. Die laufenden Seiten bleiben davon unberührt. Die Ampel auf der Übersicht der Werkbank zeigt das Ergebnis. Schlägt eine Sicherung fehl, steht dort ein Hinweis.

## Wiederherstellen

1. Wähle unter **Werkbank → Sicherung** ganz unten die Sicherung, sieh dir den Vergleich an und bestätige.
2. DomusPagina sichert zuerst den jetzigen Stand. Solange sind die Seiten nicht erreichbar.
3. Danach startet DomusPagina von selbst neu. Melde dich mit dem Konto aus der Zeit der Sicherung an.

Geht etwas schief, bleibt alles, wie es war. Damit der Neustart klappt, braucht der Container `restart: unless-stopped` wie im Beispiel.

### Auf einem neuen Gerät

1. Richte DomusPagina neu ein und melde dich an.
2. Kopiere die Datei mit der Endung `.backup` in den Ordner für die Sicherungen. Kleinere Dateien kannst du auch auf der Seite hochladen; die Grenze setzt dein Reverse Proxy.
3. Stelle sie wieder her wie oben. DomusPagina fragt nach dem Schlüssel vom Notfallblatt.

Lade danach ein neues Notfallblatt herunter.

## Der Notfallcode

Auf dem Blatt steht auch ein Notfallcode. Damit setzt du unter `/emergency` ein neues Passwort, wenn niemand mehr hineinkommt. Er gilt einmal und nur aus dem Heimnetz. Ein neues Blatt macht den Code auf dem alten ungültig, der Schlüssel bleibt derselbe.
