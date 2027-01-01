# Arbeitsregeln für DomusPagina

[English](AGENTS.md) · **Deutsch**

Hier gelten die [Regeln der Familie](https://github.com/motom001/basis-app/blob/main/AGENTS.de.md): Sprache, Commits und Pull Requests, Issues, persönliche Daten, CI, Betrieb. Diese Datei ergänzt nur, was für DomusPagina besonders ist.

- **Personas:** [docs/personas.de.md](docs/personas.de.md). Jedes Issue nennt eine.
- **Prüfen vor einem Pull Request:** `npm run check`.
- **Einstellungen** aus der Umgebung beginnen mit `DOMUSPAGINA_`; keine ist nötig (`server/settings.ts`).
- **Releases:** Jedes `feat:` und `fix:` auf `main` wird ein eigenes Release, nicht erst wöchentlich, und jedes Image ist ein Release: einfache Versionen wie `0.2.0`, nie `-next…` (`.github/workflows/release.yml`). Niemand ändert die Version oder `CHANGELOG.md` von Hand.
- **Intern und extern: Der Port entscheidet, nie die Adresse.** DomusPagina hat zwei Ports, die dasselbe zeigen und dieselbe Anmeldung verlangen. Was eine Seite erlaubt, darf sich zwischen ihnen unterscheiden, im Heimnetz bis zu „ohne Anmeldung“, weil sich ein Tablet im Flur nicht anmelden kann. Das weicht von der Regel der Familie ab, dass kein Netz als sicher gilt, in diesen Grenzen:
  - Ein Zugriff ist nur deshalb intern, weil er am Port für das Heimnetz ankam. Den öffnet der Admin im Heimnetz, und der Reverse Proxy bekommt ihn nie. Keine Kopfzeile und keine Adresse macht einen externen Zugriff zu einem internen.
  - An diesem Port schließt die Adresse nur: Was von außerhalb des Heimnetzes oder über einen Proxy kommt, wird abgewiesen. Sie öffnet nie etwas.
  - Ein Netz allein öffnet nichts. Eine neue Seite ist intern und verlangt eine Anmeldung; „ohne Anmeldung“ wählt ein Mensch, für eine Seite und einen Weg. Werkbank, Konten und die Routen der App verlangen immer eine Anmeldung, an beiden Ports.
  - Ohne den Port für das Heimnetz ist jeder Zugriff extern.
  - Änderungen zählen nur von der Adresse, an die sie gehen, für jeden Port für sich (`server/origin.ts`).
- **Was mehr als eine App braucht,** kommt als Paket in basis-app, nicht in dieses Repository.
