# Einrichten

[English](setup.md) · **Deutsch**

Für den Menschen, der DomusPagina betreibt. Du brauchst einen Rechner mit Docker, der immer läuft, etwa ein NAS, und einen Reverse Proxy mit https davor, wenn es unter einem Namen erreichbar sein soll.

## Starten

1. Leg einen Ordner für DomusPagina an und die [docker-compose.yml](../../docker-compose.yml) hinein.
2. Leg daneben den Ordner `data` an. Der Container läuft als Besitzer dieses Ordners. Leg ihn deshalb als der Benutzer an, der später Dateien hineinlegen soll.
3. Trage in der Compose-Datei bei `DOMUSPAGINA_PUBLIC_URL` die Adresse für die Menschen ein, etwa `https://pages.example.org`, und bei `DOMUSPAGINA_ADMIN_EMAIL` deine eigene E-Mail-Adresse.
4. Starte ihn und lies das erste Passwort:

   ```sh
   docker compose up -d
   docker compose logs domuspagina
   ```

5. Melde dich an und ändere das Passwort unter **Mein Konto → Sicherheit**. Das erste Passwort steht nur einmal im Protokoll des Containers.

## Den Reverse Proxy davorstellen

Leite die Adresse mit https auf Port `3000` des Containers. Achte auf drei Dinge:

- **Große Dateien:** Der Proxy muss Uploads bis 50 MB durchlassen (nginx: `client_max_body_size 50m`).
- **Kein Zwischenspeicher für Dateien:** Lass **Cache Assets** im Nginx Proxy Manager aus, sonst könnten Dateien geschlossener Seiten ohne Anmeldung herausgegeben werden.
- **Die Adresse muss dieselbe sein** wie in `DOMUSPAGINA_PUBLIC_URL`. Aus ihr entstehen Einladungslinks und die Adresse für den Assistenten.

Die Compose-Datei im Beispiel öffnet den Port nur für den Rechner selbst (`127.0.0.1`). Läuft dein Proxy auf einem anderen Rechner oder in einem Container, nimm beide in dasselbe Docker-Netz oder ändere diese Zeile.

## Einstellungen

Jede Einstellung ist freiwillig und beginnt mit `DOMUSPAGINA_`:

| Einstellung   | Vorgabe                 | Was es ist                                  |
| ------------- | ----------------------- | ------------------------------------------- |
| `PUBLIC_URL`  | `http://localhost:3000` | Die Adresse für die Menschen                |
| `ADMIN_EMAIL` | `admin@example.org`     | Das erste Konto, beim ersten Start angelegt |
| `PORT`        | `3000`                  | Der Port                                    |
| `DATA_DIR`    | `/data`                 | Datenbank, Server-Schlüssel, Seiten         |
| `SITES_DIR`   | `sites` in den Daten    | Die Seiten mit ihren Fassungen und Daten    |
| `INBOX_DIR`   | `inbox` in den Daten    | Hier werden neue ZIP-Dateien abgelegt       |
| `TRUST_PROXY` | `auto`                  | Wessen `X-Forwarded-For` zählt              |

## Aktualisieren

```sh
docker compose pull
docker compose up -d
```

Seiten und Konten bleiben in `data`. Während der Container neu startet, sind die Seiten einen Moment lang nicht erreichbar. Offene Seiten von DomusPagina zeigen oben einen Balken, solange der Server weg ist, und einen mit **Seite neu laden**, sobald die neue Version läuft.

## Sichern

Alles liegt im Ordner `data`: Konten, Seiten mit ihren Fassungen und Daten und der Server-Schlüssel. **Sichere ihn als Ganzes.** Ohne die Datei `server.key` lassen sich die geheimen Einstellungen deiner Seiten nicht mehr lesen.

Damit die Kopie sicher stimmig ist, halte den Container für diesen Moment an:

```sh
docker compose stop
# den Ordner data kopieren
docker compose start
```

Zum Zurückholen: Container anhalten, den kopierten Ordner an seine Stelle legen, wieder starten.
