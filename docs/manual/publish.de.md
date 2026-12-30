# Veröffentlichen und zurückgehen

[English](publish.md) · **Deutsch**

Jeder Weg legt eine neue Fassung an. Hat die Seite einen Server, übernimmt die neue Fassung erst, wenn sie antwortet; bis dahin, und wenn sie nicht startet, bleibt die alte online.

![Eine Seite in der Werkbank mit Einstellungen und Fassungen](images/sites-de.png)

## Drei Wege für Menschen

**Im Browser.** **Werkbank → Seiten → ZIP-Datei hochladen.** Der schnellste Weg für eine einzelne Datei.

**Über den Eingangsordner.** Leg die ZIP-Datei in den Ordner `data/inbox`, zum Beispiel über ein Netzlaufwerk. DomusPagina schaut alle paar Sekunden nach und nimmt die Datei, sobald sie vollständig kopiert ist. Danach liegt sie in `inbox/done`, oder in `inbox/failed` mit einer Textdatei daneben, in der der Grund steht.

**Als Ordner im Eingang.** Leg den Ordner selbst hinein. Ein Ordner wird nie von selbst übernommen: Drück in der Werkbank unter **Seiten** auf **Übernehmen**.

Ein Assistent hat zwei weitere Wege: [Der Assistent](assistant.de.md).

## Nach neuen Fassungen suchen

**Werkbank → Seiten → Nach neuen Fassungen suchen** schaut sofort in den Eingangsordner und sagt, was gefunden wurde, auch wenn nichts da war.

## Zurückgehen

Öffne die Seite in der Werkbank. Unter **Fassungen** stehen die letzten zehn, mit Datum und Herkunft. Drück auf **Hierhin zurück**, und diese Fassung ist wieder online.

Was die Seite selbst gespeichert hat, bleibt, wie es ist: Zurückgehen ändert die Dateien, nicht die Daten. Hat eine neue Fassung ihre Datenbank umgebaut, kommt die ältere damit vielleicht nicht zurecht.

## Einstellungen einer Seite

Braucht eine Seite eine Adresse oder einen Schlüssel, hat sie in der Werkbank den Teil **Einstellungen**. Füll ihn aus und drück auf **Speichern und neu starten**.

- Einstellungen gehören zur Seite, nicht zu einer Fassung. Sie bleiben beim Veröffentlichen und beim Zurückgehen.
- **Geheime** Einstellungen werden verschlüsselt gespeichert und nie wieder gezeigt. Im Feld steht dann „gespeichert, bleibt verborgen“. Zum Ändern gibst du den neuen Wert ein.
- Solange eine nötige fehlt, startet die Seite nicht und meldet **Einstellungen fehlen**.

## Neu starten und entfernen

- **Neu starten** startet die aktuelle Fassung noch einmal, etwa wenn eine Seite hängt.
- **Seite entfernen** löscht sie **endgültig, mit allen Fassungen und Daten**. Die Werkbank fragt vorher noch einmal nach.

## Grenzen

Eine ZIP-Datei darf 50 MB groß sein, entpackt 100 MB und 2.000 Dateien. Der Server einer Seite hat 256 MB Speicher und beim Start 20 Sekunden Zeit zu antworten.
