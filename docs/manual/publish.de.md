# Veröffentlichen und zurückgehen

[English](publish.md) · **Deutsch**

Jeder Weg legt eine neue Fassung an. Hat die Seite einen Server, übernimmt die neue Fassung erst, wenn sie antwortet; bis dahin, und wenn sie nicht startet, bleibt die alte online.

![Eine Seite in der Werkbank mit ihren Schaltern und Fassungen](images/sites-de.png)

## Drei Wege für Menschen

**Im Browser.** **Werkbank → Seiten → + ZIP-Datei hochladen.** Der schnellste Weg für eine einzelne Datei.

**Über den Eingangsordner.** Leg die ZIP-Datei in den Ordner `data/inbox`, zum Beispiel über ein Netzlaufwerk. DomusPagina schaut alle paar Sekunden nach und stellt die Datei online, sobald sie vollständig kopiert ist, oder zeigt sie erst an und wartet: [Du hast die Wahl](#sofort-oder-erst-anzeigen). Danach liegt sie in `inbox/done`, oder in `inbox/failed` mit einer Textdatei daneben, in der der Grund steht.

**Als Ordner im Eingang.** Leg den Ordner selbst hinein. Ein Ordner wird nie von selbst übernommen: Drück in der Werkbank unter **Seiten** auf **Übernehmen**.

Ein KI-Assistent hat zwei weitere Wege: [KI-Assistenten](assistant.de.md).

## Sofort oder erst anzeigen

**Werkbank → Einstellungen → Eingang** legt fest, was mit einer neuen ZIP-Datei im Eingangsordner passiert:

- **Sofort online stellen** ist die Voreinstellung.
- **Erst anzeigen und warten:** Die Seite bekommt in der Liste die Marke **Neue Fassung**, und auf der Übersicht steht ein Hinweis. Drück auf **Online stellen**, wenn es dir passt. Eine neue Seite steht unter **Wartet im Eingang**; klick sie an, um zu sehen, was es ist. Bis dahin bleibt die ZIP-Datei in `data/inbox`; willst du sie nicht, lösch sie dort.

![Die Seite „Eingang“ in der Werkbank](images/inbox-de.png)

Jede Seite kann eine eigene Wahl haben: Öffne sie unter **Seiten** und wähle bei **Neue Fassungen aus dem Eingang**. Stellst du auf „sofort“ um, gehen auch wartende Dateien online. Warten mehrere Dateien für eine Seite, gehen sie von der ältesten bis zur neuesten online.

Eine kaputte ZIP-Datei wird in beiden Fällen sofort abgelehnt. Was der KI-Assistent veröffentlicht und was du im Browser hochlädst, geht sofort online, außer die Seite ist [offline](#neu-starten-offline-nehmen-und-entfernen).

## Nach neuen Fassungen suchen

**Werkbank → Seiten → Nach neuen Fassungen suchen** schaut sofort in den Eingangsordner und sagt, was gefunden wurde, auch wenn nichts da war.

## Zurückgehen

Öffne die Seite in der Werkbank. Klapp den Teil **Fassungen** auf: Dort stehen die letzten zehn, mit Datum und Herkunft. Drück auf **Hierhin zurück**, und diese Fassung ist wieder online.

Auf der Platte liegen sie im Datenordner unter `sites/<id>/versions`. Eine Sicherung ist das nicht, denn alles liegt im selben Datenordner: [So sicherst du DomusPagina](backup.de.md).

Was die Seite selbst gespeichert hat, bleibt, wie es ist: Zurückgehen ändert die Dateien, nicht die Daten. Hat eine neue Fassung ihre Datenbank umgebaut, kommt die ältere damit vielleicht nicht zurecht.

## Einstellungen einer Seite

Braucht eine Seite eine Adresse oder einen Schlüssel, hat sie in der Werkbank den Teil **Einstellungen**. Füll ihn aus und drück auf **Speichern und neu starten**.

- Einstellungen gehören zur Seite, nicht zu einer Fassung. Sie bleiben beim Veröffentlichen und beim Zurückgehen.
- **Geheime** Einstellungen werden verschlüsselt gespeichert und nie wieder gezeigt. Im Feld steht dann „gespeichert, bleibt verborgen“. Zum Ändern gibst du den neuen Wert ein.
- Solange eine nötige fehlt, startet die Seite nicht und meldet **Einstellungen fehlen**.

## Neu starten, offline nehmen und entfernen

- **Neu starten** startet die aktuelle Fassung noch einmal, etwa wenn eine Seite hängt. Eine Seite nur aus Dateien hat keinen Server, da gibt es nichts neu zu starten.
- **Offline nehmen** hält die Seite an, ohne etwas zu löschen. Sie verschwindet unter den Anwendungen, und ihre Adresse öffnet sich für niemanden, auch nicht für dich und nicht ohne Anmeldung. Fassungen, Daten, Einstellungen und Berechtigungen bleiben. **Online stellen** holt sie zurück.
- **Seite entfernen** löscht sie **endgültig, mit allen Fassungen und Daten**. Die Werkbank fragt vorher noch einmal nach.

Eine Seite, die offline ist, bleibt es auch, wenn DomusPagina neu startet. Neue Fassungen aus dem Eingang, vom Hochladen oder vom KI-Assistenten werden nur abgelegt; online stellen kann der KI-Assistent sie nicht. **Online stellen** startet dann die aktuelle Fassung. Startet sie nicht, bleibt die Seite offline, und auf ihrer Seite steht der Grund. Willst du lieber eine ältere Fassung, drück vorher auf **Hierhin zurück**.

Wartet im Eingang eine ZIP-Datei für eine Seite, die offline ist, heißt ihr Knopf **Übernehmen** statt **Online stellen**: Er legt die Fassung ab, und die Seite bleibt offline.

## Grenzen

Eine ZIP-Datei darf 50 MB groß sein, entpackt 100 MB und 2.000 Dateien. Für den Server einer Seite gelten Grenzen bei Arbeitsspeicher, CPU, Zeit und Daten: [Grenzen eines Servers](../sites.de.md#grenzen-eines-servers).
