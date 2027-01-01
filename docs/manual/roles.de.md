# Rollen und Berechtigungen

[English](roles.md) · **Deutsch**

Eine **Rolle** ist eine Gruppe von Benutzern, etwa „Eltern“ oder „Kinder“. Unter **Berechtigungen** legst du für jede Seite fest, welche Rollen sie öffnen dürfen, im Heimnetz und von außen. DomusPagina entscheidet nur, ob jemand hineinkommt; was ein Mensch in einer Seite tun darf, regelt die Seite selbst.

## Eine Rolle anlegen

![Die Seite Rollen mit den Benutzern einer Rolle](images/roles-de.png)

1. **Werkbank → Rollen → + Rolle**, einen Namen eintragen, dann **Rolle anlegen**.
2. Hake an, wer in dieser Rolle ist. Das gilt sofort.

Dieselben Haken findest du auf der Seite jedes Benutzers unter **Rollen für Seiten**.

Die Rolle **Alle Nutzer** gibt es immer. Jeder mit einem Konto ist darin, herausnehmen kann man niemanden.

Mit dem Verwalten haben Rollen nichts zu tun: Wer die Werkbank öffnen darf, legst du weiterhin beim Benutzer fest, siehe [Jemanden verwalten lassen](people.de.md#jemanden-verwalten-lassen).

## Intern und extern

Jede Seite hat zwei Wege, und für jeden legst du fest, ob sie dort veröffentlicht ist und wer sie öffnen darf:

- **Intern** ist dein Heimnetz, über [einen eigenen Port](setup.de.md#der-port-für-dein-heimnetz).
- **Extern** ist die Adresse, die du unterwegs benutzt, also meist aus dem Internet.

Beide sehen gleich aus: dieselbe Anmeldung, dieselben Anwendungen, dieselbe Werkbank. Nur die Adresse, die jemand benutzt, entscheidet über den Weg. Wer zu Hause die externe Adresse öffnet, kommt von extern.

Die Schalter findest du auf der Seite selbst, unter **Werkbank → Seiten**:

![Eine Seite mit den Schaltern für intern und extern](images/sites-de.png)

- **Intern veröffentlichen** ist bei einer neuen Seite an, für alle Nutzer.
- **Extern veröffentlichen** ist bei einer neuen Seite aus, und noch darf niemand hinein. Schalte es ein und lege dann unter **Berechtigungen** fest, wer sie öffnen darf.
- **Was ausgeschaltet ist, bleibt für alle zu,** ob angemeldet oder nicht. Deine Wahl der Rollen bleibt für später gespeichert.

## Festlegen, wer was öffnen darf

**Werkbank → Berechtigungen** zeigt eine Tabelle: die Seiten als Zeilen, die Rollen als Spalten. Klapp eine Seite mit dem Pfeil auf, dann siehst du **Veröffentlichung: Intern** und **Veröffentlichung: Extern**.

![Die Seite Berechtigungen: Seiten mit ihren zwei Wegen als Zeilen, Rollen als Spalten](images/rights-de.png)

| Feld einer Seite  | Was es heißt                                         |
| ----------------- | ---------------------------------------------------- |
| **✓**             | Diese Rolle darf die Seite intern und extern öffnen. |
| gestrichelt **I** | Nur intern.                                          |
| gestrichelt **E** | Nur extern.                                          |
| **–**             | Gar nicht, außer eine andere Rolle erlaubt es.       |

- **Ein Klick auf die Seite** setzt alle Wege, auf denen sie veröffentlicht ist. **Ein Klick darunter** setzt nur den einen.
- **Ein Haken ohne grünes Feld** gilt schon durch **Alle Nutzer** oder **Ohne Anmeldung**, da gibt es nichts zu ändern.
- **Eine blasse Zeile** ist ein Weg, auf dem die Seite nicht veröffentlicht ist.
- **Nur für bestimmte Menschen:** Schalte bei der Seite **Alle Nutzer** aus, dann die Rollen ein.
- **Es gilt für alle, auch für dich.** Wer verwalten darf, kann die Tabelle immer ändern.
- Deine Wahl bleibt, auch wenn eine neue Fassung kommt. Entfernst du eine Seite und veröffentlichst sie später wieder, fängt sie von vorn an.
- Wer eine Seite auf keinem der beiden Wege öffnen darf, sieht ihre Kachel nicht, und ihre Adresse antwortet, als gäbe es die Seite nicht.

**Beispiel:** Das Tablet im Flur zeigt eine Seite ohne Anmeldung, und unterwegs darf sie nur ein bestimmter Mensch öffnen. Schalte beide Wege ein. Setz bei **Intern** den Haken unter **Ohne Anmeldung** und bei **Extern** nur den bei der Rolle dieses Menschen. Auf dem Tablet trägst du die interne Adresse ein; sie steht auf der Seite in der Werkbank.

## Eine Seite ohne Anmeldung öffnen

Die letzte Spalte, **Ohne Anmeldung**, ist auf beiden Wegen aus, bis du sie einschaltest.

**Intern** öffnet dann jeder in deinem Heimnetz die Seite, auch Gäste im selben Netz.

**Extern** fragt DomusPagina noch einmal nach, denn dann öffnet **jeder, der die Adresse erreicht**, die Seite. Ist dein DomusPagina aus dem Internet erreichbar, sind das auch Fremde. Deine anderen Seiten bleiben geschlossen.

Schau vorher auf drei Dinge:

1. **Nichts Privates darin.** Alles im Ordner `public` ist lesbar, ebenso alles, was der Server der Seite antwortet.
2. **Am besten eignen sich Seiten, die nur etwas anzeigen.** Alle Seiten teilen sich eine Adresse mit DomusPagina. Können Fremde etwas eintippen und die Seite zeigt es ungeprüft an, kann ihr Text in deinem Browser als Programm laufen, sobald du die Seite ansiehst, und mit deiner Anmeldung handeln. Formulare für Fremde brauchen eine Seite, die solchen Text nur als Text zeigt.
3. **Lass den Zwischenspeicher des Proxys aus.** Im Nginx Proxy Manager heißt er **Cache Assets**. Er könnte Bilder und andere Dateien geschlossener Seiten ohne Anmeldung herausgeben.

Einschalten kann das nur ein Mensch, nicht der KI-Assistent. Der KI-Assistent kann aber eine neue Fassung einer schon offenen Seite veröffentlichen, und Fremde sehen sie sofort.

## Was eine Seite über ihren Besucher erfährt

Jede Seite, die du öffnest, kann erfahren, wer du bist: **Name, E-Mail-Adresse, Rollen** und ob du angemeldet bist. Das gilt für alle Seiten, auch für die vom KI-Assistenten. Veröffentliche also nur Seiten, denen du vertraust. Von Menschen ohne Anmeldung erfährt eine Seite nur, dass sie nicht angemeldet sind. So liest eine Seite es aus: [So ist eine Seite aufgebaut](../sites.de.md#wer-gerade-da-ist).
