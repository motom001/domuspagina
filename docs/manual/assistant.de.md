# KI-Assistenten

[English](assistant.md) · **Deutsch**

Ein KI-Assistent kann Seiten bauen und veröffentlichen. Er erreicht DomusPagina über [CustosHome](https://github.com/motom001/custoshome), das dich vor jeder Änderung fragt, oder [direkt](#ohne-custoshome-verbinden); dann kann DomusPagina fragen.

## Verbinden

1. **Werkbank → KI-Assistenten → + Schlüssel.** Ein Textblock erscheint. **Er wird nur jetzt gezeigt.**
2. Kopiere den Block in die Einstellungen des Pakets DomusPagina in CustosHome.

![Der Bereich „KI-Assistenten“ mit Adresse und Schlüssel](images/assistant-de.png)

Behandle den Schlüssel wie ein Passwort: Füge ihn nie in einen Chat ein. Ist er in falsche Hände geraten, drück auf **Schlüssel erneuern**; der alte gilt sofort nicht mehr. Liegt deine Anmeldung schon eine Weile zurück, sollst du vor dem Anlegen oder Entfernen bestätigen, dass du es bist.

## Ohne CustosHome verbinden

Ein KI-Assistent, der MCP spricht, kann den Schlüssel auch direkt benutzen, unter `<Adresse>/mcp`.

**Schalte vorher „DomusPagina fragt vor jeder Änderung“ ein**, unter **Werkbank → KI-Assistenten**. Jede Änderung braucht dann zwei Schritte:

1. Der KI-Assistent bekommt eine Vorschau: welche Dateien neu, geändert oder entfernt sind und welche Fassung ersetzt wird. Geschehen ist noch nichts.
2. Er zeigt dir die Vorschau. Nach deinem Ja ruft er noch einmal auf, und erst dann geschieht die Änderung. Das gilt einmal, fünf Minuten lang und nur für genau das, was in der Vorschau stand.

Ob der KI-Assistent dich wirklich gefragt hat, kann DomusPagina nicht sehen. Verbinde deshalb nur einen KI-Assistenten direkt, der dir seine Aufrufe zeigt, bevor sie laufen. CustosHome ist strenger: Es fragt dich selbst, auf deinem Handy.

Lass den Schalter **für CustosHome aus**. Sonst wirst du zweimal gefragt, und das Übergeben einer ZIP-Datei klappt nicht.

## Worum du bitten kannst

- „Bau eine Seite, die zeigt, welche Tonne morgen rauskommt, und veröffentliche sie.“
- „Mach die Überschrift auf der Pflanzenseite grün.“
- „Warum startet die Pflanzenseite nicht?“
- „Geh zurück auf die Fassung von gestern.“

## Was er kann und was nicht

| Er kann                                                       | Er kann nicht                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Seiten auflisten, ihre Dateien und Ausgaben lesen             | geheime Einstellungen lesen                                              |
| geänderte Dateien als neue Fassung veröffentlichen            | Einstellungen ändern                                                     |
| einen Link für eine ganze ZIP-Datei holen                     | eine Seite entfernen                                                     |
| eine Seite neu starten, zu einer früheren Fassung zurückgehen | Konten sehen oder ändern                                                 |
|                                                               | eine Seite offline nehmen oder wieder online stellen                     |
|                                                               | Rollen ändern, wo eine Seite veröffentlicht ist oder wer sie öffnen darf |

Jedes Werkzeug sagt, ob es liest oder schreibt, damit eine App für KI-Assistenten sie unterscheiden kann. Nach dem Auflisten und Lesen wird nie gefragt.

Der Link für eine ZIP-Datei gilt einmal und zehn Minuten lang. Geheime Werte trägst du selbst in der Werkbank ein: [Einstellungen einer Seite](publish.de.md#einstellungen-einer-seite).

Alles, was der KI-Assistent tut, steht unter **Werkbank → Protokoll**, und an jeder Fassung steht **von einem KI-Assistenten** oder **über einen Upload-Link**.
