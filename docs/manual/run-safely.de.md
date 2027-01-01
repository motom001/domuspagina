# DomusPagina sicher betreiben

[English](run-safely.md) · **Deutsch**

Für den Menschen, der DomusPagina betreibt. Diese Seite sagt, was es darf und was mit den Daten geschieht, damit du entscheiden kannst, wie du sie schützt.

## Was DomusPagina darf

| Wer oder was               | Darf                                                                                                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DomusPagina selbst**     | die Ordner `data` und `backup` lesen und beschreiben, dazu den Ordner mit deinem Zertifikat lesen, falls du einen einbindest. Es läuft ohne Root und ändert nichts in anderen Systemen.                                     |
| **Der Server einer Seite** | die eigene Fassung und die eigenen Einstellungen lesen, den eigenen Datenordner beschreiben und das Netz benutzen, auch dein Heimnetz. Er startet keine anderen Programme und sieht weder andere Seiten noch die Datenbank. |
| **Wer verwalten darf**     | alles in den eigenen Bereichen der Werkbank: Seiten veröffentlichen und entfernen, festlegen, wer sie öffnen darf, Konten verwalten.                                                                                        |
| **Ein KI-Assistent**       | nur mit dem Schlüssel aus der Werkbank: Seiten lesen, veröffentlichen, neu starten und eine frühere Fassung zurückholen. Was er nicht kann: [KI-Assistenten](assistant.de.md#was-er-kann-und-was-nicht).                    |

**Veröffentliche nur Seiten, deren Code du vertraust.** Sie teilen sich eine Adresse mit DomusPagina, das Skript einer Seite könnte also im Namen dessen handeln, der sie ansieht: [Was die Seiten voneinander trennt](../sites.de.md#was-die-seiten-voneinander-trennt).

## Welche Daten darin liegen

Alles liegt im Ordner `data`, und wer diesen Ordner hat, hat alles:

- **Konten:** Namen, E-Mail-Adressen, Bilder, Passwörter nur als Prüfwert, Anmeldungen mit Adresse und Browser.
- **Seiten:** ihre Dateien, die letzten zehn Fassungen und was sie selbst gespeichert haben. Wie vertraulich das ist, hängt von der Seite ab.
- **Geheime Einstellungen der Seiten:** versiegelt mit dem Serverschlüssel. Die Datei `server.key` liegt im selben Ordner.
- **Fehler und Meldungen,** mit den Bildern, die jemand angehängt hat.
- **Das Protokoll** im Ordner `log`. Es nennt Konten und was sie getan haben, und bleibt 7 Tage. Ändern kannst du das unter **Werkbank → Protokollierung**.

Die Sicherungen liegen in einem eigenen Ordner und sind verschlüsselt. Ihr Schlüssel steht nur auf dem Notfallblatt und in `data`.

## Wohin Daten gehen

Von sich aus sendet DomusPagina nichts. Etwas verlässt es nur, wenn du das willst:

- **Nach neueren Versionen suchen** unter **Werkbank → Versionen** fragt GitHub, endoflife.date und das Verzeichnis von npm, und nur, wenn du den Knopf drückst. Sie sehen die Internetadresse deines Servers und dass ein DomusPagina fragt, nichts über deine Seiten oder Konten.
- **KI-Assistenten** bekommen die Dateien und Ausgaben einer Seite, die sie lesen. Mit CustosHome dazwischen reicht es sie an den KI-Assistenten weiter, den du dort benutzt.
- **Ein Log-Server,** falls du unter **Protokollierung** einen einträgst, bekommt jeden Eintrag: über UDP und TCP unverschlüsselt, über TLS verschlüsselt.
- **Ein Anbieter für die Anmeldung,** falls du einen einrichtest, erfährt, wer sich wann anmeldet.
- **Seiten** können von sich aus etwas abrufen und senden. Was sie tun, steht in ihrem Code, nicht in DomusPagina.
- **Jede Seite, die du öffnest,** erfährt deinen Namen, deine E-Mail-Adresse und deine Rollen: [Was eine Seite über ihren Besucher erfährt](roles.de.md#was-eine-seite-über-ihren-besucher-erfährt).

## Worum du dich kümmern kannst

- **Erster Start.** Wer ein frisches DomusPagina zuerst öffnet, wird Admin. Richte es gleich nach dem Start ein, bevor es aus dem Internet erreichbar ist. War jemand schneller, halte es an, lösche den Ordner `data` und starte neu: Es liegt noch nichts darin.
- **Zugriff von außen.** Nimm einen Reverse Proxy mit https und leite nur Port `3000` an ihn weiter, nie Port `3001`: [Einrichten](setup.de.md). Ohne https gehen Passwörter unverschlüsselt durchs Netz. Wer ein VPN benutzt, braucht gar keinen Zugang aus dem Internet.
- **Seiten ohne Anmeldung.** Öffne nur, was Fremde sehen dürfen: [Eine Seite ohne Anmeldung öffnen](roles.de.md#eine-seite-ohne-anmeldung-öffnen).
- **Anmeldung.** Verlange einen zweiten Faktor oder einen Passkey wenigstens von allen, die verwalten dürfen: [Die Anmeldung sicherer machen](people.de.md#die-anmeldung-sicherer-machen).
- **Der Schlüssel für KI-Assistenten.** Behandle ihn wie ein Passwort und erneuere ihn, wenn ihn jemand anderes gesehen haben könnte.
- **Sicherung.** Leg den Ordner `backup` auf eine andere Platte und eine weitere Kopie an einen anderen Ort, zum Beispiel außer Haus. Bewahre das Notfallblatt getrennt von beiden auf: [Sichern und wiederherstellen](backup.de.md).
- **Updates.** Sicherheitskorrekturen gibt es nur in der neuesten Version: [Aktualisieren](setup.de.md#aktualisieren).
