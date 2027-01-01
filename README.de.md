# DomusPagina

[English](README.md) · **Deutsch**

<img src="public/logo.svg" alt="" width="96" height="96" />

[![Release](https://img.shields.io/github/v/release/motom001/domuspagina?label=Release)](https://github.com/motom001/domuspagina/releases/latest)
[![Lizenz](https://img.shields.io/badge/Lizenz-Apache--2.0-blue)](LICENSE)
[![Projekt unterstützen](https://img.shields.io/badge/Unterst%C3%BCtzen-GitHub_Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/motom001)

Ein Container für alle kleinen Seiten eines Zuhauses, für Menschen mit eigenem Server.

Bilder, Handbuch und wie du es einrichtest: **<https://motom001.github.io/domuspagina/de/>**. Diese Seite ist der technische Teil.

Jede Seite ist ein Ordner mit Dateien und, wenn sie einen braucht, einem kleinen Node.js-Server mit eigener SQLite-Datenbank. Neue Fassungen gehen online, ohne dass ein Image gebaut oder der Container neu gestartet wird.

**Stand:** erste Fassung, im täglichen Versuch.

- **Eine neue Fassung in Sekunden:** eine ZIP-Datei schicken oder nur die geänderten Dateien. Die neue Fassung übernimmt, sobald sie antwortet; startet sie nicht, bleibt die alte.
- **Mit einem Klick zurück:** Die letzten zehn Fassungen jeder Seite bleiben.
- **Eine Anmeldung für alle Seiten, und du bestimmst, wer was sieht:** Rollen legen fest, wer welche Seite öffnen darf. Für jede Seite wählst du auch, ob sie im Heimnetz, im Internet oder in beidem veröffentlicht ist. Ohne Anmeldung ist sie nur offen, wenn du es so einstellst.
- **Alle Anwendungen auf einen Blick:** Nach der Anmeldung stehen die veröffentlichten Seiten als Kacheln unter „Anwendungen“; jede öffnet sich in einem neuen Tab. Daneben finden Admins die Werkbank.
- **Ein KI-Assistent kann veröffentlichen:** DomusPagina hat einen eigenen MCP-Server. [CustosHome](https://github.com/motom001/custoshome) reicht die Werkzeuge weiter, mit seinen Rechten und Bestätigungen.

**Handbuch:** <https://motom001.github.io/domuspagina/de/manual/>, auch als Dateien in [docs/manual](docs/manual/README.de.md). So ist eine Seite aufgebaut: [docs/sites.de.md](docs/sites.de.md).

## Betreiben

Nimm [docker-compose.yml](docker-compose.yml), trage bei `DOMUSPAGINA_PUBLIC_URL` die Adresse für die Menschen ein, dann:

```sh
docker compose up -d
```

Öffne gleich danach die Adresse und richte DomusPagina ein: Wer sie zuerst öffnet, wird Admin.

Stell deinen Reverse Proxy mit https davor. Im Ordner `data` liegt alles: Konten, Seiten mit ihren Fassungen und Daten und der Server-Schlüssel. Verschlüsselte Sicherungen macht DomusPagina selbst, in den Ordner `backup`: [Sichern und wiederherstellen](docs/manual/backup.de.md). Der Container findet selbst heraus, wem der Ordner gehört, und läuft als dieser Benutzer.

Jede Einstellung ist freiwillig und beginnt mit `DOMUSPAGINA_`:

| Einstellung    | Vorgabe                             | Was es ist                                                             |
| -------------- | ----------------------------------- | ---------------------------------------------------------------------- |
| `PORT`         | `3000`                              | Der Port für den Reverse Proxy                                         |
| `HOME_PORT`    | `3001`                              | Der Port für das Heimnetz, `off` für keinen                            |
| `HOME_CERT`    | keine                               | Datei mit dem Zertifikat für diesen Port; damit gibt es dort nur https |
| `HOME_KEY`     | keine                               | Datei mit dem privaten Schlüssel dazu                                  |
| `HOME_URL`     | keine                               | Die Adresse dieses Ports, nur zum Anzeigen                             |
| `DATA_DIR`     | `.data`, Image: `/data`             | Datenbank, Server-Schlüssel, Seiten                                    |
| `SITES_DIR`    | `sites` in den Daten                | Die Seiten mit ihren Fassungen und Daten                               |
| `SITE_DATA_MB` | `1024`                              | Wie viele MB eine Seite im Datenordner ablegen darf                    |
| `INBOX_DIR`    | `inbox` in den Daten                | Hier werden neue ZIP-Dateien abgelegt                                  |
| `BACKUP_DIR`   | `.data/backups`, im Image `/backup` | Hierhin kommen die verschlüsselten Sicherungen                         |
| `PUBLIC_URL`   | `http://localhost:PORT`             | Die Adresse für die Menschen, etwa die deines Reverse Proxy            |
| `LOG_LEVEL`    | `info`                              | Wie viel im Protokoll steht, bis du es in der Werkbank festlegst       |
| `TRUST_PROXY`  | `auto`                              | Wessen `X-Forwarded-For` zählt                                         |

## Ohne Docker ausprobieren

```sh
npm install
npm run dev
```

Öffne <http://localhost:3000> und richte es ein. Um neu anzufangen, lösche den Ordner `.data`.

## Was ist wo

| Ordner     | Inhalt                                                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| `shared/`  | Name, Bereiche, Texte auf Deutsch und Englisch, `site.json`                                                            |
| `server/`  | Konten, Fassungen, laufende Seiten, Werkzeuge für den KI-Assistenten                                                   |
| `src/`     | Die Arbeitsfläche „Anwendungen“ und die Werkbank im Browser                                                            |
| `website/` | Die Webseite mit dem Handbuch für GitHub Pages (`npm run website`)                                                     |
| `docs/`    | [Handbuch](docs/manual/README.de.md), [so ist eine Seite aufgebaut](docs/sites.de.md), [Personas](docs/personas.de.md) |

## Regeln

- Code und Doku auf Englisch, Deutsch ist die erste weitere Sprache jedes Textes.
- Niemals personenbezogene Daten: Beispiele, Tests und Bilder nutzen ausgedachte Daten.
- Jedes Issue geht von einer [Persona](docs/personas.de.md) aus; die Labels stehen als Code in `.github/labels.yml`.
- Aus jeder Neuerung und jeder Korrektur wird von selbst ein [Release](https://github.com/motom001/domuspagina/releases) mit eigenem Image.
- Der Schutz von `main` steht als Code in `.github/rulesets/main.json`.
- So arbeiten wir: [AGENTS.de.md](AGENTS.de.md). Eine Sicherheitslücke melden: [SECURITY.de.md](SECURITY.de.md).

## Lizenz

[Apache-2.0](LICENSE). Im Image steckt auch die Arbeit anderer: Ihre Lizenzen und Hinweise stehen in `/app/THIRD-PARTY-NOTICES.txt`, in `third-party-notices.txt` der App im Browser und in `/usr/share/licenses`. Jeder Teil mit seiner Lizenz: [licenses.basis-app.de](https://licenses.basis-app.de/).
