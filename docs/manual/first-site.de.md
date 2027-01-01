# Deine erste Seite

[English](first-site.md) · **Deutsch**

In fünf Minuten vom leeren Ordner zur Kachel unter **Anwendungen**. Du brauchst einen Texteditor und ein Konto, das DomusPagina verwalten darf.

## 1. Einen Ordner anlegen

```text
muell/
├── site.json
└── public/
    └── index.html
```

In der `site.json` steht, wie die Seite heißt:

```json
{
  "id": "muell",
  "name": "Müllkalender",
  "description": "Welche Tonne kommt morgen raus?"
}
```

`public/index.html` ist die Seite selbst:

```html
<!doctype html>
<html lang="de">
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <title>Müllkalender</title>
  <h1>Morgen: Papier</h1>
</html>
```

## 2. Eine ZIP-Datei daraus machen

Komprimiere den Ordner: unter Windows Rechtsklick → **In ZIP-Datei komprimieren**, am Mac Rechtsklick → **Komprimieren**. Ob der Ordner selbst oder nur sein Inhalt in der ZIP-Datei liegt, ist egal.

## 3. Hochladen

Öffne **Werkbank → Seiten → + ZIP-Datei hochladen** und wähle die Datei. Einen Moment später steht die Seite in der Liste, und alle mit einem Konto sehen die Kachel **Müllkalender** unter **Anwendungen**. Sie öffnet sich im Heimnetz; für unterwegs gibt es den Schalter [Extern veröffentlichen](roles.de.md#intern-und-extern).

![Der Bereich „Seiten“ in der Werkbank, eine Seite ist geöffnet](images/sites-de.png)

## 4. Etwas ändern

Ändere die `index.html`, mach wieder eine ZIP-Datei daraus und lade sie genauso hoch. An der `id` in der `site.json` erkennt DomusPagina, dass es dieselbe Seite ist: Sie wird Fassung 2. **Behalte die `id`**; mit einer anderen bekommst du eine zweite Seite.

## Wie es weitergeht

- **Verweise innerhalb der Seite sind relativ:** `style.css` oder `bilder/tonne.png`, nicht `/style.css`, denn die Seite liegt unter `/s/muell/`.
- **Etwas speichern oder abrufen?** Dann braucht die Seite einen kleinen Server. [So ist eine Seite aufgebaut](../sites.de.md#mit-einem-server) zeigt einen mit Datenbank.
- **Etwas zum Eintragen,** etwa eine Adresse oder ein Schlüssel? Führ es unter `settings` auf und schreib es nie in die Dateien. Siehe [Einstellungen einer Seite](publish.de.md#einstellungen-einer-seite).
- **Veröffentliche nur Code, dem du vertraust.** Alle Seiten teilen sich eine Adresse. Warum das wichtig ist: [Was die Seiten voneinander trennt](../sites.de.md#was-die-seiten-voneinander-trennt).
