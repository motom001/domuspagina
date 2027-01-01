# Einrichten

[English](setup.md) · **Deutsch**

Für den Menschen, der DomusPagina betreibt. Du brauchst einen Rechner mit Docker, der immer läuft, etwa ein NAS, und einen Reverse Proxy mit https davor, wenn es unter einem Namen erreichbar sein soll.

## Starten

1. Leg einen Ordner für DomusPagina an und die [docker-compose.yml](../../docker-compose.yml) hinein.
2. Leg daneben die Ordner `data` und `backup` an (`backup` am besten auf einer anderen Platte, siehe [Sichern](backup.de.md)). Der Container läuft als Besitzer von `data`. Leg beide deshalb als der Benutzer an, der später Dateien hineinlegen soll.
3. Trage in der Compose-Datei bei `DOMUSPAGINA_PUBLIC_URL` die Adresse für die Menschen ein, etwa `https://pages.example.org`.
4. Starte ihn:

   ```sh
   docker compose up -d
   ```

5. Öffne gleich danach die Adresse im Browser. DomusPagina fragt nach der Sprache und deinem eigenen Konto und zeigt alles noch einmal; mit **Jetzt einrichten** bist du angemeldet.

**Wer das frische DomusPagina zuerst öffnet, richtet es ein** und wird Admin. Mach es deshalb gleich nach dem Start, am besten, bevor die Adresse aus dem Internet erreichbar ist. Sobald es ein Konto gibt, ist der Assistent für immer geschlossen.

![Der Assistent beim ersten Start](images/first-start-de.png)

## Den Reverse Proxy davorstellen

Leite die Adresse mit https auf Port `3000` des Containers. Achte auf drei Dinge:

- **Große Dateien:** Der Proxy muss Uploads bis 50 MB durchlassen (nginx: `client_max_body_size 50m`).
- **Kein Zwischenspeicher für Dateien:** Lass **Cache Assets** im Nginx Proxy Manager aus, sonst könnten Dateien geschlossener Seiten ohne Anmeldung herausgegeben werden.
- **Die Adresse muss dieselbe sein** wie in `DOMUSPAGINA_PUBLIC_URL`. Aus ihr entstehen Einladungslinks und die Adresse für den KI-Assistenten.

Die Compose-Datei im Beispiel öffnet den Port nur für den Rechner selbst (`127.0.0.1`). Läuft dein Proxy auf einem anderen Rechner oder in einem Container, nimm beide in dasselbe Docker-Netz oder ändere diese Zeile.

## Der Port für dein Heimnetz

Port `3001` ist der Weg aus dem Heimnetz. Er zeigt dasselbe wie Port `3000`, mit denselben Konten; der Port entscheidet nur, ob ein Zugriff als [intern oder extern](roles.de.md#intern-und-extern) zählt. Eine neue Seite öffnet sich zuerst an Port `3001`, über den Reverse Proxy erst, wenn du sie extern veröffentlichst.

- **Im Heimnetz öffnen:** Die Compose-Datei im Beispiel tut das mit `"3001:3001"`. Hat der Container eine eigene Adresse in deinem Netz, ist nichts zu tun. Die Adresse lautet dann `http://<Adresse von DomusPagina im Heimnetz>:3001`.
- **Leite ihn nie ins Internet weiter,** weder im Router noch im Reverse Proxy. Der Proxy bekommt nur Port `3000`.
- **Ohne Zertifikat** geht alles unverschlüsselt durch dein Netz, auch Passwörter. Vertraust du darin nicht allen, [schalte https ein](#ein-anderer-port-und-https-im-heimnetz).
- **Du willst nur einen Port?** Setz `DOMUSPAGINA_HOME_PORT` auf `off`. Dann zählt jeder Zugriff als extern, und du veröffentlichst jede neue Seite von Hand extern.

DomusPagina richtet sich danach, an welchem Port ein Zugriff ankommt, nicht danach, was er über sich selbst sagt. Als zweites Schloss weist es an Port `3001` alles ab, was von einer Adresse außerhalb des Heimnetzes kommt oder Spuren eines Proxys trägt, und nennt es im Protokoll. Eine Weiterleitung, die beides verbirgt, etwa ein Stream im Nginx Proxy Manager, lässt sich nicht erkennen.

### Ein anderer Port und https im Heimnetz

Beide Ports sind Einstellungen: `DOMUSPAGINA_PORT` für den Reverse Proxy, `DOMUSPAGINA_HOME_PORT` für das Heimnetz. Mit `80`, oder mit `443` und einem Zertifikat, muss niemand einen Port eintippen. Für https häng einen Ordner mit deinem Zertifikat ein, auch ein Wildcard-Zertifikat geht:

```yaml
environment:
  DOMUSPAGINA_HOME_PORT: 443
  DOMUSPAGINA_HOME_CERT: /certs/fullchain.pem
  DOMUSPAGINA_HOME_KEY: /certs/privkey.pem
  DOMUSPAGINA_HOME_URL: https://home.example.org
volumes:
  - ./certs:/certs:ro
```

- **Häng den Ordner ein, nicht die einzelnen Dateien,** sonst kommt eine erneuerte Datei nicht im Container an. DomusPagina schaut jede Minute nach und übernimmt ein erneuertes Zertifikat ohne Neustart.
- **Der Besitzer von `data` muss beide Dateien lesen können,** denn als dieser Benutzer läuft der Container.
- **Ein Zertifikat gilt für Namen, nicht für eine IP-Adresse.** Gib DomusPagina im DNS deines Heimnetzes einen Namen, der auf seine Adresse im Heimnetz zeigt, und nimm diesen Namen auf dem Tablet.
- **Nie ohne Verschlüsselung:** Ist das Zertifikat beim Start nicht nutzbar, bleibt der Heimnetz-Port zu. Ist ein erneuertes fehlerhaft, bleibt das bisherige. Den Grund nennt das Protokoll, und Port `3000` läuft in beiden Fällen weiter.
- **Port nicht erlaubt?** Docker lässt Container mit eigenem Netz `80` und `443` ohne Root nutzen. Steht `EACCES` im Protokoll, ergänze beim Dienst `sysctls: ["net.ipv4.ip_unprivileged_port_start=0"]`.

## Einstellungen

Jede Einstellung ist freiwillig und beginnt mit `DOMUSPAGINA_`:

| Einstellung    | Vorgabe                 | Was es ist                                                                               |
| -------------- | ----------------------- | ---------------------------------------------------------------------------------------- |
| `PUBLIC_URL`   | `http://localhost:3000` | Die Adresse für die Menschen                                                             |
| `PORT`         | `3000`                  | Der Port für den Reverse Proxy                                                           |
| `HOME_PORT`    | `3001`                  | Der Port für das Heimnetz, `off` für keinen                                              |
| `HOME_CERT`    | keine                   | Datei mit dem Zertifikat für diesen Port; damit gibt es dort nur https                   |
| `HOME_KEY`     | keine                   | Datei mit dem privaten Schlüssel dazu                                                    |
| `HOME_URL`     | keine                   | Die Adresse dieses Ports, für Links von außen                                            |
| `DATA_DIR`     | `/data`                 | Datenbank, Server-Schlüssel, Seiten                                                      |
| `SITES_DIR`    | `sites` in den Daten    | Die Seiten mit ihren Fassungen und Daten                                                 |
| `SITE_DATA_MB` | `1024`                  | Wie viele MB eine Seite im Datenordner ablegen darf                                      |
| `INBOX_DIR`    | `inbox` in den Daten    | Hier werden neue ZIP-Dateien abgelegt                                                    |
| `BACKUP_DIR`   | `/backup`               | Hierhin kommen die Sicherungen                                                           |
| `LOG_LEVEL`    | `info`                  | Wie viel im Protokoll steht, bis du es in der Werkbank festlegst; `debug` für 24 Stunden |
| `TRUST_PROXY`  | `auto`                  | Wessen `X-Forwarded-For` zählt                                                           |

## Aktualisieren

```sh
docker compose pull
docker compose up -d
```

Seiten und Konten bleiben in `data`. Während der Container neu startet, sind die Seiten einen Moment lang nicht erreichbar. Offene Seiten von DomusPagina zeigen oben einen Balken, solange der Server weg ist, und einen mit **Seite neu laden**, sobald die neue Version läuft. **Werkbank → Versionen** sucht auf Knopfdruck nach einer neueren; dafür fragt es GitHub, endoflife.date und npm.

**Wenn du die Zwei-Faktor-Anmeldung verlangst** und von einer Version vor 0.10.0 kommst: Wer noch keinen zweiten Faktor hat, richtet ihn gleich nach dem Update ein, auch wenn er gerade angemeldet ist. Weiterarbeiten bis zur nächsten Anmeldung kann nur, wer sich angemeldet hat, bevor du die Pflicht eingeschaltet hast. Ein Admin kann sich dabei nicht aussperren: Auf der Seite zum Einrichten kann er die Pflicht für Admins wieder ausschalten.

## Sichern

DomusPagina sichert sich selbst in den Ordner, den du als `/backup` einhängst. So schaltest du es ein und stellst etwas wieder her: [Sichern und wiederherstellen](backup.de.md).
