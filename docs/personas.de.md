# Personas

[English](personas.md) · **Deutsch**

Jedes Issue und jede Funktion von DomusPagina geht von einer dieser Personas aus: Wer braucht es, in welcher Lage? Sie sind ausgedacht; Ähnlichkeiten mit echten Menschen sind Zufall. Jede Persona hat ein Label `persona:<schlüssel>` (`.github/labels.yml`) und einen Eintrag in den Issue-Formularen (`.github/ISSUE_TEMPLATE/`).

## Alex, nutzt die Seiten · `persona:alex`

Alex öffnet die Seiten des Zuhauses am Handy, oft im Vorbeigehen: Was ist diesen Monat fällig, wer gießt die Pflanzen?

- **Will** eine Adresse und eine Anmeldung für alles.
- **Braucht** Seiten, die sofort aufgehen und auf einem kleinen Bildschirm gut lesbar sind.
- **Sorgt sich** darum, dass andere Privates sehen.
- **In Alex’ Worten:** „Ich will nur schnell etwas nachsehen.“

## Sam, Admin · `persona:sam`

Sam betreibt DomusPagina zu Hause, auf einem kleinen Server hinter einem Reverse Proxy, und ist sorgfältig, aber kein Sicherheitsprofi.

- **Will** neue Seiten aufstellen, ohne ein Image zu bauen oder noch einen Container einzurichten.
- **Braucht** einen Weg zurück zur vorigen Fassung, ein Protokoll und einen einzigen Ordner zum Sichern.
- **Sorgt sich** darum, dass eine Seite die anderen stört und dass Schlüssel in Dateien herumliegen.
- **In Sams Worten:** „ZIP-Datei rein, Seite läuft. Wenn nicht, bleibt die alte.“

## Dana, baut die Seiten · `persona:dana`

Dana baut kleine Seiten, meist zusammen mit einem KI-Assistenten, und pflegt DomusPagina auf den Paketen von [basis-app](https://github.com/motom001/basis-app).

- **Will** eine Zeile ändern und sie einen Moment später live sehen.
- **Braucht** wenige Regeln für eine Seite, das Protokoll der Seite und ausgedachte Daten zum Testen.
- **Sorgt sich** um Seiten, die nur auf einem Rechner laufen.
- **In Danas Worten:** „Ein Ordner, eine `site.json`, fertig.“
