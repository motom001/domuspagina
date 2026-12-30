# So ist eine Seite aufgebaut

[English](sites.md) · **Deutsch**

Eine Seite ist ein Ordner mit einer `site.json`. Alles im Ordner `public` wird ausgeliefert, wie es ist, unter `/s/<id>/`. Verweise innerhalb der Seite sind relativ (`api/list`, nicht `/api/list`).

```json
{
  "id": "plants",
  "name": "Plants",
  "description": "Who watered what, and when",
  "start": "server.mjs",
  "settings": [
    {
      "key": "WEATHER_URL",
      "name": "Weather service",
      "help": "For example http://192.168.1.20:8080"
    },
    { "key": "WEATHER_KEY", "name": "Key", "secret": true, "required": true }
  ]
}
```

| Feld          | Was es ist                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`          | Teil der Adresse: Kleinbuchstaben, Ziffern und `-`                                                                                                           |
| `name`        | Der Name auf der Kachel unter „Anwendungen“                                                                                                                  |
| `description` | Eine Zeile darunter, freiwillig                                                                                                                              |
| `files`       | Ordner mit den Dateien, die unverändert ausgeliefert werden; Vorgabe `public`                                                                                |
| `start`       | Die Node.js-Datei des Servers, freiwillig; ohne sie besteht die Seite nur aus Dateien                                                                        |
| `settings`    | Was ein Mensch in der Werkbank ausfüllt; der Server findet jede Einstellung in seiner Umgebung. Geheime werden versiegelt gespeichert und nie wieder gezeigt |

## Mit einem Server

Anfragen, zu denen es keine Datei gibt, gehen an den Server der Seite.

```js
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(`${process.env.SITE_DATA}/plants.db`);
db.exec("CREATE TABLE IF NOT EXISTS watered (plant TEXT, person TEXT, at INTEGER)");

createServer((request, response) => {
  if (request.method === "POST")
    db.prepare("INSERT INTO watered VALUES (?, ?, ?)").run(
      "Monstera",
      decodeURIComponent(request.headers["x-site-user"] ?? ""),
      Date.now(),
    );
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(db.prepare("SELECT * FROM watered").all()));
}).listen(Number(process.env.SITE_PORT), "127.0.0.1");
```

- **`SITE_PORT`**: Hier zuhören. Der Server muss binnen 20 Sekunden antworten, dann übernimmt die neue Fassung.
- **`SITE_DATA`**: Der einzige Ordner, in den er schreiben darf. Er bleibt, wenn eine neue Fassung kommt.
- **`x-site-user`**: Der Name des angemeldeten Menschen, kodiert mit `encodeURIComponent`. **`x-site-base`**: Die Adresse der Seite, etwa `/s/plants/`.
- Pakete werden nicht installiert: Was du brauchst, gehört in die ZIP-Datei. Nativer Code und andere Programme laufen nicht. Jeder Server hat 256 MB Speicher.

## Veröffentlichen

Alle Wege führen an dieselbe Stelle, und jeder legt eine neue Fassung an:

1. **Werkbank → Seiten → ZIP-Datei hochladen.**
2. **Eingangsordner:** Leg die ZIP-Datei in `data/inbox`, zum Beispiel über ein Netzlaufwerk. DomusPagina stellt sie online, sobald sie vollständig ist, oder zeigt sie erst an, je nach Wahl unter **Werkbank → Einstellungen → Eingang**. **Werkbank → Seiten → Nach neuen Fassungen suchen** schaut sofort nach und sagt, was gefunden wurde.
3. **Ordner im Eingang:** Leg den Ordner selbst dort ab und drück in der Werkbank auf „Übernehmen“.
4. **Assistent:** `publish_files` schickt nur die geänderten Dateien; `upload_link` gibt eine Adresse für eine ganze ZIP-Datei, die einmal und zehn Minuten lang gilt: `curl -T plants.zip "<Link>"`.

Jeder Schritt steht unter **Werkbank → Protokoll**: gesucht, gefunden, geladen, online oder abgelehnt, mit dem Grund in den Details.

Eine ZIP-Datei darf 50 MB groß sein, entpackt 100 MB und 2.000 Dateien.

## Was die Seiten voneinander trennt

Der Server einer Seite läuft als eigener Prozess hinter dem Rechtemodell von Node: Er liest nur seine eigene Fassung und seine Daten, startet keine anderen Programme und sieht weder die Einstellungen anderer Seiten noch die Datenbank von DomusPagina. Das Netz darf er benutzen, weil die meisten Seiten etwas abrufen.

Das schützt vor Versehen, nicht vor bösem Code: Alle Seiten teilen sich eine Adresse. Das Skript einer Seite könnte also eine andere Seite oder DomusPagina selbst im Namen des Menschen aufrufen, der sie gerade ansieht. **Veröffentliche nur Seiten, deren Code du vertraust.**
