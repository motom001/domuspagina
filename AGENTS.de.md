# Arbeitsregeln für DomusPagina

[English](AGENTS.md) · **Deutsch**

Hier gelten die [Regeln der Familie](https://github.com/motom001/basis-app/blob/main/AGENTS.de.md): Sprache, Commits und Pull Requests, Issues, persönliche Daten, CI, Betrieb. Diese Datei ergänzt nur, was für DomusPagina besonders ist.

- **Personas:** [docs/personas.de.md](docs/personas.de.md). Jedes Issue nennt eine.
- **Prüfen vor einem Pull Request:** `npm run check`.
- **Einstellungen** aus der Umgebung beginnen mit `DOMUSPAGINA_`; keine ist nötig (`server/settings.ts`).
- **Releases:** Jedes `feat:` und `fix:` auf `main` wird ein eigenes Release, nicht erst wöchentlich, und jedes Image ist ein Release: einfache Versionen wie `0.2.0`, nie `-next…` (`.github/workflows/release.yml`). Niemand ändert die Version oder `CHANGELOG.md` von Hand.
- **Was mehr als eine App braucht,** kommt als Paket in basis-app, nicht in dieses Repository.
