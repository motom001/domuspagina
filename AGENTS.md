# Working rules for DomusPagina

**English** · [Deutsch](AGENTS.de.md)

The [rules of the family](https://github.com/motom001/basis-app/blob/main/AGENTS.md) hold here: language, commits and pull requests, issues, personal data, CI, operations. This file adds only what is special to DomusPagina.

- **Personas:** [docs/personas.md](docs/personas.md). Every issue names one.
- **Check before a pull request:** `npm run check`.
- **Settings** from the environment start with `DOMUSPAGINA_`; none is required (`server/settings.ts`).
- **Releases:** every `feat:` and `fix:` on `main` becomes a release of its own, not a weekly one, and every image is a release: plain versions such as `0.2.0`, never `-next…` (`.github/workflows/release.yml`). Nobody changes the version or `CHANGELOG.md` by hand.
- **Internal and external: the port decides, never the address.** DomusPagina has two ports that show the same and ask for the same sign-in. What a site allows may differ between them, up to "without sign-in" at home, because a tablet in the hallway cannot sign in. This departs from the family's rule that no network counts as safe, within these limits:
  - A visit is internal only because it arrived at the port for the home network, which the admin opens at home and the reverse proxy never gets. No header and no address makes an external visit an internal one.
  - On that port the address only closes: what comes from outside the home network or through a proxy is refused. It never opens anything.
  - A network alone opens nothing. A new site is internal and asks for a sign-in; "without sign-in" is a choice of a person, for one site and one way. The Workbench, the accounts and the routes of the app always ask for a sign-in, on both ports.
  - Without the port for the home network every visit is an external one.
  - Changes count only from the address they are sent to, for each port by itself (`server/origin.ts`).
- **What more than one app needs** goes into basis-app as a package, not into this repository.
