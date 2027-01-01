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
- **`x-site-base`**: Eine Kopfzeile jeder Anfrage mit der Adresse der Seite, etwa `/s/plants/`. Wer gerade da ist, steht in [weiteren Kopfzeilen](#wer-gerade-da-ist).
- Pakete werden nicht installiert: Was du brauchst, gehört in die ZIP-Datei. Nativer Code und andere Programme laufen nicht. Für jeden Server gelten [Grenzen](#grenzen-eines-servers).

## Grenzen eines Servers

Sie sind weit genug für jede Seite, die funktioniert. Eine fehlerhafte Seite hindern sie daran, alles andere zu bremsen oder den Speicherplatz zu füllen.

| Was                | Grenze                                                                                         | Wenn sie erreicht ist                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Arbeitsspeicher    | 256 MB                                                                                         | Der Server endet und startet neu                                                              |
| CPU                | Fünf Minuten Volllast ohne Pause; DomusPagina hat immer Vorrang                                | Der Server wird angehalten und startet nach fünf Minuten neu                                  |
| Start              | 20 Sekunden bis zur ersten Antwort                                                             | Die Fassung geht nicht online, die vorherige bleibt                                           |
| Antwort            | Zwei Minuten bis zu ihrem Beginn; danach darf sie weiterlaufen, etwa für Live-Werte oder Video | Der Besucher bekommt den Fehler 504                                                           |
| Datenordner        | 1024 MB und 20.000 Dateien; eine andere Größe setzt `DOMUSPAGINA_SITE_DATA_MB`                 | Der Server steht, bis ein Mensch den Ordner leert oder mehr erlaubt und die Seite neu startet |
| Eine Datei         | So groß, wie der ganze Datenordner sein darf                                                   | Das Schreiben scheitert mit `EFBIG`                                                           |
| Gleichzeitig offen | 1024 Dateien und Verbindungen                                                                  | Jede weitere scheitert mit `EMFILE`                                                           |

Welche Grenze es war, steht unter **Was die Seite geschrieben hat** und im Protokoll der Werkbank.

## Wer gerade da ist

Wo eine Seite veröffentlicht ist, nur im Heimnetz oder auch von außen, und wer sie öffnen darf, legt ein Mensch in der Werkbank fest ([Rollen und Berechtigungen](manual/roles.de.md)). DomusPagina prüft das vor jeder Anfrage, bei Dateien wie beim Server. Die Seite braucht also keine eigene Anmeldung. Will sie verschiedenen Menschen Verschiedenes zeigen oder erlauben, kann sie erfahren, wer da ist.

**Der Server** findet es in den Kopfzeilen jeder Anfrage. Kopfzeilen mit diesen Namen, die von außen kommen, entfernt DomusPagina.

| Kopfzeile          | Was es ist                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| `x-site-signed-in` | `yes` oder `no`; `no` gibt es nur auf einer Seite, die ohne Anmeldung offen ist                 |
| `x-site-user`      | Der Name, kodiert mit `encodeURIComponent`; fehlt ohne Anmeldung                                |
| `x-site-email`     | Die E-Mail-Adresse, ebenso kodiert; fehlt ohne Anmeldung                                        |
| `x-site-roles`     | Die Namen der Rollen, jeder kodiert, mit Komma verbunden; leer ohne Rolle, fehlt ohne Anmeldung |

```js
const person = (request) => {
  const read = (name) => decodeURIComponent(request.headers[name] ?? "");
  return {
    signedIn: request.headers["x-site-signed-in"] === "yes",
    name: read("x-site-user"),
    email: read("x-site-email"),
    roles: (request.headers["x-site-roles"] ?? "")
      .split(",")
      .filter(Boolean)
      .map(decodeURIComponent),
  };
};
```

**Eine Seite nur aus Dateien** fragt im Browser nach. Die Adresse `_person` gehört auf jeder Seite DomusPagina:

```js
const person = await (await fetch("_person")).json();
// { "signedIn": true, "name": "Alex", "email": "alex@example.org", "roles": ["Eltern"] }
```

Für eine Begrüßung reicht das. Was sonst niemand sehen darf, muss der Server entscheiden, denn was im eigenen Browser läuft, kann jeder ändern.

- Die Rolle „Alle Nutzer“ wird nicht genannt, denn `signedIn` sagt dasselbe.
- Ohne Anmeldung sind `name` und `email` `null` und `roles` leer. Ein Link auf `/signin?next=/s/plants/` führt zur Anmeldung und wieder zurück.
- Benennt jemand eine Rolle in der Werkbank um, bekommt die Seite den neuen Namen.
- **Auf einer Seite ohne Anmeldung können Fremde alles Mögliche schicken.** Zeig, was sie eingetippt haben, nur als Text (`textContent`), nie als HTML.

## Veröffentlichen

Alle Wege führen an dieselbe Stelle, und jeder legt eine neue Fassung an:

1. **Werkbank → Seiten → + ZIP-Datei hochladen.**
2. **Eingangsordner:** Leg die ZIP-Datei in `data/inbox`, zum Beispiel über ein Netzlaufwerk. DomusPagina stellt sie online, sobald sie vollständig ist, oder zeigt sie erst an, je nach Wahl unter **Werkbank → Einstellungen → Eingang**. **Werkbank → Seiten → Nach neuen Fassungen suchen** schaut sofort nach und sagt, was gefunden wurde.
3. **Ordner im Eingang:** Leg den Ordner selbst dort ab und drück in der Werkbank auf „Übernehmen“.
4. **KI-Assistent:** `publish_files` schickt nur die geänderten Dateien; `upload_link` gibt eine Adresse für eine ganze ZIP-Datei, die einmal und zehn Minuten lang gilt: `curl -T plants.zip "<Link>"`.

Jeder Schritt steht unter **Werkbank → Protokoll**: gesucht, gefunden, geladen, online oder abgelehnt, mit dem Grund in den Details.

Eine ZIP-Datei darf 50 MB groß sein, entpackt 100 MB und 2.000 Dateien.

## Was die Seiten voneinander trennt

Der Server einer Seite läuft als eigener Prozess hinter dem Rechtemodell von Node: Er liest nur seine eigene Fassung und seine Daten, startet keine anderen Programme und sieht weder die Einstellungen anderer Seiten noch die Datenbank von DomusPagina. Das Netz darf er benutzen, weil die meisten Seiten etwas abrufen.

Das schützt vor Versehen, nicht vor bösem Code: Alle Seiten teilen sich eine Adresse. Das Skript einer Seite könnte also eine andere Seite oder DomusPagina selbst im Namen des Menschen aufrufen, der sie gerade ansieht. Auch die Rollen schützen davor nicht. **Veröffentliche nur Seiten, deren Code du vertraust.**

Eine Website unter einer anderen Adresse, auch unter einem anderen Port desselben Servers, kann nichts im Namen eines angemeldeten Menschen ändern: DomusPagina nimmt Änderungen nur von der eigenen Adresse an. Der Port für das Heimnetz zählt dabei als eigene Adresse.
