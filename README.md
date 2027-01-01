# DomusPagina

**English** · [Deutsch](README.de.md)

<img src="public/logo.svg" alt="" width="96" height="96" />

[![Release](https://img.shields.io/github/v/release/motom001/domuspagina?label=Release)](https://github.com/motom001/domuspagina/releases/latest)
[![Licence](https://img.shields.io/badge/Licence-Apache--2.0-blue)](LICENSE)
[![Support the project](https://img.shields.io/badge/Support-GitHub_Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/motom001)

One container for all the small pages of a home, for people who run their own server.

Pictures, manual and how to install it: **<https://motom001.github.io/domuspagina/en/>**. This page is the technical part.

Each page is a folder with files and, if it needs one, a small Node.js server with its own SQLite database. New versions go live without building an image or restarting the container.

**Status:** first version, in daily trial.

- **A new version in seconds:** send a ZIP file or only the changed files. The new version takes over once it answers; if it does not start, the old one stays.
- **Back with one click:** the last ten versions of every page stay.
- **One sign-in for every page, and you choose who sees what:** roles decide who may open which page. For each page you also choose whether it is published at home, on the internet or both. It is open without sign-in only if you say so.
- **All apps on one page:** after sign-in, everyone sees the published pages as tiles under “Apps”; each opens in a new tab. Admins find the Workbench beside it.
- **An AI assistant can publish:** DomusPagina has its own MCP server. [CustosHome](https://github.com/motom001/custoshome) passes its tools on, with its rights and confirmations.

**Manual:** <https://motom001.github.io/domuspagina/en/manual/>, also as files in [docs/manual](docs/manual/README.md). How a page is built: [docs/sites.md](docs/sites.md).

## Run it

Take [docker-compose.yml](docker-compose.yml), set `DOMUSPAGINA_PUBLIC_URL` to the address people use, then:

```sh
docker compose up -d
```

Open the address right away and set DomusPagina up: whoever opens it first becomes its admin.

Put your reverse proxy with https in front. The folder `data` holds everything: accounts, pages with their versions and data, and the server key. DomusPagina makes encrypted backups by itself, into the folder `backup`: [Back up and restore](docs/manual/backup.md). The container finds the owner of that folder by itself and runs as that user.

Every setting is optional and starts with `DOMUSPAGINA_`:

| Setting        | Default                           | What it is                                                   |
| -------------- | --------------------------------- | ------------------------------------------------------------ |
| `PORT`         | `3000`                            | The port for the reverse proxy                               |
| `HOME_PORT`    | `3001`                            | The port for the home network, `off` for none                |
| `HOME_CERT`    | none                              | File with the certificate for that port; with it, https only |
| `HOME_KEY`     | none                              | File with its private key                                    |
| `HOME_URL`     | none                              | The address of that port, only to show it                    |
| `DATA_DIR`     | `.data`, image: `/data`           | Database, server key, pages                                  |
| `SITES_DIR`    | `sites` in the data               | The pages with their versions and data                       |
| `SITE_DATA_MB` | `1024`                            | How many MB a page may keep in its data folder               |
| `INBOX_DIR`    | `inbox` in the data               | Where new ZIP files are dropped                              |
| `BACKUP_DIR`   | `.data/backups`, image: `/backup` | Where the encrypted backups go                               |
| `PUBLIC_URL`   | `http://localhost:PORT`           | The address people use, such as your reverse proxy           |
| `LOG_LEVEL`    | `info`                            | How much the log tells until you choose it in the Workbench  |
| `TRUST_PROXY`  | `auto`                            | Whose `X-Forwarded-For` counts                               |

## Try it without Docker

```sh
npm install
npm run dev
```

Open <http://localhost:3000> and set it up. To start over, delete the folder `.data`.

## What is where

| Folder     | Content                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------- |
| `shared/`  | Name, areas, texts in English and German, `site.json`                                               |
| `server/`  | Accounts, versions, running pages, tools for the AI assistant                                       |
| `src/`     | The work area and the Workbench in the browser                                                      |
| `website/` | The website with the manual for GitHub Pages (`npm run website`)                                    |
| `docs/`    | [Manual](docs/manual/README.md), [how a page is built](docs/sites.md), [personas](docs/personas.md) |

## Rules

- Code and docs in English, German is the first further language of every text.
- No personal data, ever: examples, tests and pictures use made-up data.
- Every issue starts from a [persona](docs/personas.md); labels are code in `.github/labels.yml`.
- Every feature and fix becomes a [release](https://github.com/motom001/domuspagina/releases) with its own image, by itself.
- The protection of `main` is code in `.github/rulesets/main.json`.
- How we work: [AGENTS.md](AGENTS.md). Report a vulnerability: [SECURITY.md](SECURITY.md).

## Licence

[Apache-2.0](LICENSE). The image also holds the work of others: their licences and notices are in `/app/THIRD-PARTY-NOTICES.txt`, in `third-party-notices.txt` of the app in the browser, and in `/usr/share/licenses`. Every part with its licence: [licenses.basis-app.de](https://licenses.basis-app.de/en/).
