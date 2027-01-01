# Wenn etwas nicht klappt

[English](problems.md) · **Deutsch**

Zwei Stellen verraten das meiste: Unter **Werkbank → Protokoll** steht jeder Schritt von DomusPagina, mit dem Grund in den Details eines Eintrags. Unter **Was die Seite geschrieben hat**, ganz unten bei einer Seite, steht, was ihr eigener Server gemeldet hat.

![Das Protokoll in der Werkbank mit einem geöffneten Eintrag](images/log-de.png)

Im Protokoll steht auch, wer sich angemeldet und wer was geändert hat. Es liegt im Ordner `data/log`, ein Neustart leert es also nicht, und reicht eine Woche zurück. Unter **Werkbank → Protokollierung** legst du fest, wie viel geschrieben wird, wo und wie lange es bleibt und ob es auch an einen Log-Server geht. In der Sicherung ist es nicht enthalten.

## Jemand hat einen Fehler gemeldet

Alle können im Menü unter ihrem Namen **Fehler melden** wählen: was passiert ist, auf Wunsch mit Bild. Die Seite ergänzt Version, Browser und die zuletzt geöffneten Seiten. Du findest die Meldungen unter **Werkbank → Fehler**, zusammen mit Fehlern, die DomusPagina selbst bemerkt hat, und einen Hinweis auf der Übersicht. Drück auf **Als erledigt markieren**, wenn die Sache geklärt ist.

## Meine ZIP-Datei wurde abgelehnt

Die Meldung nennt den Grund, bisher nur auf Englisch. Die üblichen:

| Meldung                                           | Was du tun kannst                                                                                    |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `site.json is missing at the top …`               | Die `site.json` muss ganz oben in der ZIP-Datei liegen oder in dem einen Ordner darin, nicht tiefer. |
| `site.json is not valid JSON.`                    | Oft ein Komma zu viel oder ein fehlendes Anführungszeichen.                                          |
| `"id" needs lower-case letters …`                 | Nur `a` bis `z`, Ziffern und `-`, am Anfang ein Buchstabe, höchstens 40 Zeichen.                     |
| `site.json starts "…", but that file is missing.` | Die unter `start` genannte Datei ist nicht in der ZIP-Datei oder anders geschrieben.                 |
| `The file name "…" is not allowed.`               | Keine versteckten Dateien (mit Punkt am Anfang) und keins dieser Zeichen: `: * ? " < > \|`           |
| `The ZIP file is too large.`                      | Höchstens 50 MB, entpackt 100 MB und 2.000 Dateien.                                                  |

## Mit meiner Datei im Eingangsordner passiert nichts

- Drück auf **Nach neuen Fassungen suchen**; dann siehst du, was da ist.
- Hat die Seite die Marke **Neue Fassung**? Dann wartet die Datei, bis du auf **Online stellen** drückst: [Sofort oder erst anzeigen](publish.de.md#sofort-oder-erst-anzeigen).
- Endet der Name auf `.zip`? Liegt die Datei direkt in `inbox`, nicht in einem Ordner darunter?
- Schau in `inbox/failed`: Eine Textdatei neben der ZIP-Datei sagt, warum sie abgelehnt wurde.
- Ein Ordner wartet, bis du auf **Übernehmen** drückst.

## Die Seite startet nicht

Gab es schon eine Fassung davor, bleibt sie solange online. Öffne **Was die Seite geschrieben hat**.

- **Sie antwortet nicht rechtzeitig:** Der Server muss binnen 20 Sekunden unter `127.0.0.1` auf dem Port aus `SITE_PORT` zuhören.
- **Sie darf etwas nicht lesen oder schreiben:** Eine Seite liest nur ihre eigenen Dateien und schreibt nur in den Ordner aus `SITE_DATA`.
- **Ein Paket fehlt:** Es wird nichts installiert. Was der Server braucht, gehört in die ZIP-Datei.

## Eine Seite meldet „Für dich nicht offen“

- **Nur von außen?** Eine neue Seite ist nur intern veröffentlicht. Öffne sie in der Werkbank, schalte **Extern veröffentlichen** ein und lege dann unter **Berechtigungen** fest, wer sie öffnen darf: [Intern und extern](roles.de.md#intern-und-extern).
- **Auch zu Hause?** Schau auf die Adresse. Mit der externen Adresse kommst du von außen, auch wenn du zu Hause bist.
- **Die Adresse für das Heimnetz antwortet nicht?** Dann ist Port `3001` noch nicht offen: [Der Port für dein Heimnetz](setup.de.md#der-port-für-dein-heimnetz).

## Die Seite wurde angehalten

Dann hat sie eine ihrer [Grenzen](../sites.de.md#grenzen-eines-servers) überschritten. Welche, steht unter **Was die Seite geschrieben hat**.

- **Sie hat die CPU ausgelastet:** Meist ist es eine Endlosschleife. Nach ein paar Minuten startet sie von selbst neu. Passiert es wieder, geh zur vorherigen Fassung zurück.
- **Im Datenordner liegt zu viel:** Räum `data/sites/<id>/data` auf oder erlaube mit `DOMUSPAGINA_SITE_DATA_MB` mehr. Drück danach auf **Neu starten**.

## Die Seite geht auf, aber ohne Bilder oder Gestaltung

Die Verweise beginnen mit `/`. Schreib sie relativ: `style.css` statt `/style.css`.

## Das Hochladen bricht mit Fehler 413 ab

Der Reverse Proxy lässt nur kleine Dateien durch. Setz seine Grenze auf 50 MB: [Einrichten](setup.de.md#den-reverse-proxy-davorstellen).

## Ein Einladungslink führt ins Leere

`DOMUSPAGINA_PUBLIC_URL` ist nicht die Adresse, die die Menschen benutzen. Korrigiere sie, starte den Container neu und erzeuge einen neuen Link.

## Ich habe mein Passwort vergessen

Wer verwaltet, kann dir einen Passwort-Link geben. Bist du das selbst, hilft eine Datei im Ordner `data`: [So kommst du wieder hinein](people.de.md#ich-verwalte-domuspagina-und-habe-mein-passwort-vergessen).

## Ich komme trotzdem nicht weiter

Schau in die [gemeldeten Probleme](https://github.com/motom001/domuspagina/issues) oder melde ein neues. Dort ist alles öffentlich: Lass Namen, Adressen, Passwörter und Schlüssel weg. Für eine Sicherheitslücke gilt der Weg in [SECURITY.de.md](../../SECURITY.de.md).
