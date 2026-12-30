# Working rules for DomusPagina

**English** · [Deutsch](AGENTS.de.md)

The [rules of the family](https://github.com/motom001/basis-app/blob/main/AGENTS.md) hold here: language, commits and pull requests, issues, personal data, CI, operations. This file adds only what is special to DomusPagina.

- **Personas:** [docs/personas.md](docs/personas.md). Every issue names one.
- **Check before a pull request:** `npm run check`.
- **Settings** from the environment start with `DOMUSPAGINA_`; none is required (`server/settings.ts`).
- **Releases:** every `feat:` and `fix:` on `main` becomes a release of its own, not a weekly one, and every image is a release: plain versions such as `0.2.0`, never `-next…` (`.github/workflows/release.yml`). Nobody changes the version or `CHANGELOG.md` by hand.
- **What more than one app needs** goes into basis-app as a package, not into this repository.
