# Rollen und Berechtigungen

[English](roles.md) · **Deutsch**

Eine **Rolle** ist eine Gruppe von Benutzern, etwa „Eltern“ oder „Kinder“. Unter **Berechtigungen** legst du für jede Seite fest, welche Rollen sie öffnen dürfen. DomusPagina entscheidet nur, ob jemand hineinkommt; was ein Mensch in einer Seite tun darf, regelt die Seite selbst.

## Eine Rolle anlegen

![Die Seite Rollen mit den Benutzern einer Rolle](images/roles-de.png)

1. **Werkbank → Rollen → + Rolle**, einen Namen eintragen, dann **Rolle anlegen**.
2. Hake an, wer in dieser Rolle ist. Das gilt sofort.

Dieselben Haken findest du auf der Seite jedes Benutzers unter **Rollen für Seiten**.

Die Rolle **Alle Nutzer** gibt es immer. Jeder mit einem Konto ist darin, herausnehmen kann man niemanden.

Mit dem Verwalten haben Rollen nichts zu tun: Wer die Werkbank öffnen darf, legst du weiterhin beim Benutzer fest, siehe [Jemanden verwalten lassen](people.de.md#jemanden-verwalten-lassen).

## Festlegen, wer was öffnen darf

**Werkbank → Berechtigungen** zeigt eine Tabelle: die Seiten als Zeilen, die Rollen als Spalten. Ein Klick auf ein Feld ändert es.

![Die Seite Berechtigungen: Seiten als Zeilen, Rollen als Spalten](images/rights-de.png)

| Feld                | Was es heißt                                                    |
| ------------------- | --------------------------------------------------------------- |
| grün, **Ja**        | Diese Rolle darf die Seite öffnen.                              |
| Rahmen, **Nein**    | Sie darf es nicht, außer eine andere Rolle erlaubt es.          |
| gestrichelt, **Ja** | Alle Nutzer oder Ohne Anmeldung erlaubt es schon.               |
| gelb, **Ja**        | Die Seite ist ohne Anmeldung offen, im Heimnetz oder für jeden. |

- **Nur für bestimmte Menschen:** Schalte bei der Seite **Alle Nutzer** aus, dann die Rollen ein.
- **Es gilt für alle, auch für dich.** Wer verwalten darf, kann die Tabelle immer ändern.
- Eine **neue Seite** ist zuerst für alle Nutzer offen, aber nie ohne Anmeldung. Danach bleibt deine Wahl, auch wenn eine neue Fassung kommt. Entfernst du eine Seite und veröffentlichst sie später wieder, fängt sie von vorn an.
- Wer eine Seite nicht öffnen darf, sieht ihre Kachel nicht, und ihre Adresse antwortet, als gäbe es die Seite nicht.

## Eine Seite nur im Heimnetz öffnen

Für ein Tablet im Flur gibt es die Spalte **Ohne Anmeldung, nur im Heimnetz**. Sie ist bei jeder Seite aus, bis du sie einschaltest. Die Seite hat dann eine zweite Adresse, die nur in deinem Heimnetz funktioniert:

`http://<Adresse von DomusPagina im Heimnetz>:3001/s/<Seite>/`

- **Im Heimnetz** öffnet dort jeder die Seite ohne Anmeldung, auch Gäste im selben Netz.
- **Aus dem Internet** ändert sich nichts: Die gewohnte Adresse verlangt weiterhin eine Anmeldung, auch wenn du sie zu Hause benutzt. Trage auf dem Tablet deshalb die Adresse mit `3001` ein.
- **Angemeldet ist dort niemand.** Die Seite erfährt keinen Namen, und nichts anderes von DomusPagina ist erreichbar.

Ein anderer Port, https und ein Name statt der Zahl: [Ein anderer Port und https im Heimnetz](setup.de.md#ein-anderer-port-und-https-im-heimnetz). Antwortet die Adresse nicht, ist Port `3001` noch nicht offen: [Der Port für dein Heimnetz](setup.de.md#der-port-für-dein-heimnetz).

## Eine Seite ohne Anmeldung öffnen

Die letzte Spalte, **Ohne Anmeldung**, ist bei jeder Seite aus, bis du sie einschaltest. DomusPagina fragt noch einmal nach, denn dann öffnet **jeder, der die Adresse erreicht**, die Seite. Ist dein DomusPagina aus dem Internet erreichbar, sind das auch Fremde. Deine anderen Seiten bleiben geschlossen.

Schau vorher auf drei Dinge:

1. **Nichts Privates darin.** Alles im Ordner `public` ist lesbar, ebenso alles, was der Server der Seite antwortet.
2. **Am besten eignen sich Seiten, die nur etwas anzeigen.** Alle Seiten teilen sich eine Adresse mit DomusPagina. Können Fremde etwas eintippen und die Seite zeigt es ungeprüft an, kann ihr Text in deinem Browser als Programm laufen, sobald du die Seite ansiehst, und mit deiner Anmeldung handeln. Formulare für Fremde brauchen eine Seite, die solchen Text nur als Text zeigt.
3. **Lass den Zwischenspeicher des Proxys aus.** Im Nginx Proxy Manager heißt er **Cache Assets**. Er könnte Bilder und andere Dateien geschlossener Seiten ohne Anmeldung herausgeben.

Einschalten kann das nur ein Mensch, nicht der Assistent. Der Assistent kann aber eine neue Fassung einer schon offenen Seite veröffentlichen, und Fremde sehen sie sofort.

## Was eine Seite über ihren Besucher erfährt

Jede Seite, die du öffnest, kann erfahren, wer du bist: **Name, E-Mail-Adresse, Rollen** und ob du angemeldet bist. Das gilt für alle Seiten, auch für die vom Assistenten. Veröffentliche also nur Seiten, denen du vertraust. Von Menschen ohne Anmeldung erfährt eine Seite nur, dass sie nicht angemeldet sind. So liest eine Seite es aus: [So ist eine Seite aufgebaut](../sites.de.md#wer-gerade-da-ist).
