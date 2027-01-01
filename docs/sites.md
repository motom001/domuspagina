# How a page is built

**English** · [Deutsch](sites.de.md)

A page is a folder with a `site.json`. Everything in the folder `public` is served as it is, under `/s/<id>/`. Link inside the page with relative addresses (`api/list`, not `/api/list`).

```json
{
  "id": "plants",
  "name": "Plants",
  "description": "Who watered what, and when",
  "start": "server.mjs",
  "settings": [
    {
      "key": "WEATHER_URL",
      "name": "Weather service",
      "help": "For example http://192.168.1.20:8080"
    },
    { "key": "WEATHER_KEY", "name": "Key", "secret": true, "required": true }
  ]
}
```

| Field         | What it is                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`          | Part of the address: lower-case letters, digits and `-`                                                                                    |
| `name`        | The name on the tile under Apps                                                                                                            |
| `description` | One line below it, optional                                                                                                                |
| `files`       | Folder with the files served as they are; default `public`                                                                                 |
| `start`       | The Node.js file of the server, optional; without it the page is only files                                                                |
| `settings`    | What a person fills in in the Workbench; the server finds each one in its environment. Secret ones are stored sealed and never shown again |

## With a server

Requests that match no file go to the server of the page.

```js
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";

const db = new DatabaseSync(`${process.env.SITE_DATA}/plants.db`);
db.exec("CREATE TABLE IF NOT EXISTS watered (plant TEXT, person TEXT, at INTEGER)");

createServer((request, response) => {
  if (request.method === "POST")
    db.prepare("INSERT INTO watered VALUES (?, ?, ?)").run(
      "Monstera",
      decodeURIComponent(request.headers["x-site-user"] ?? ""),
      Date.now(),
    );
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify(db.prepare("SELECT * FROM watered").all()));
}).listen(Number(process.env.SITE_PORT), "127.0.0.1");
```

- **`SITE_PORT`**: listen here. The server must answer within 20 seconds, then the new version takes over.
- **`SITE_DATA`**: the only folder it may write to. It stays when a new version comes.
- **`x-site-base`**: a header of each request with the address of the page, such as `/s/plants/`. Who is there is in [other headers](#who-is-there).
- No packages are installed: put what you need into the ZIP file. Native code and other programs do not run. Each server has [limits](#limits-of-a-server).

## Limits of a server

They are wide enough for a page that works, and keep one that does not from slowing down or filling up everything else.

| What              | Limit                                                                          | When it is reached                                                                           |
| ----------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Memory            | 256 MB                                                                         | The server ends and starts again                                                             |
| CPU               | Five minutes at full load without a break; DomusPagina always goes first       | The server is stopped and starts again after five minutes                                    |
| Start             | 20 seconds until the first answer                                              | The version does not go online, the one before stays                                         |
| Answer            | Two minutes until it begins; then it may go on, such as live values or a video | The visitor gets the error 504                                                               |
| Data folder       | 1024 MB and 20,000 files; `DOMUSPAGINA_SITE_DATA_MB` sets another size         | The server is stopped until a person clears the folder or allows more, and restarts the page |
| One file          | As large as the whole data folder may be                                       | Writing fails with `EFBIG`                                                                   |
| Open at same time | 1024 files and connections                                                     | Opening another one fails with `EMFILE`                                                      |

Which limit it was stands in **What the site wrote** and in the log of the Workbench.

## Who is there

A person decides in the Workbench where a page is published, at home or from outside too, and who may open it ([roles and rights](manual/roles.md)). DomusPagina checks that before every request, for files and server alike, so the page needs no sign-in of its own. If it wants to show or allow different things to different people, it can learn who is there.

**The server** finds it in the headers of each request. DomusPagina removes headers with these names that come from outside.

| Header             | What it is                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------------- |
| `x-site-signed-in` | `yes` or `no`; `no` only happens on a page that is open without sign-in                               |
| `x-site-user`      | The name, encoded with `encodeURIComponent`; missing without sign-in                                  |
| `x-site-email`     | The e-mail address, encoded the same way; missing without sign-in                                     |
| `x-site-roles`     | The names of the roles, each encoded, joined by commas; empty without a role, missing without sign-in |

```js
const person = (request) => {
  const read = (name) => decodeURIComponent(request.headers[name] ?? "");
  return {
    signedIn: request.headers["x-site-signed-in"] === "yes",
    name: read("x-site-user"),
    email: read("x-site-email"),
    roles: (request.headers["x-site-roles"] ?? "")
      .split(",")
      .filter(Boolean)
      .map(decodeURIComponent),
  };
};
```

**A page of files only** asks from the browser. The address `_person` belongs to DomusPagina on every page:

```js
const person = await (await fetch("_person")).json();
// { "signedIn": true, "name": "Alex", "email": "alex@example.org", "roles": ["Parents"] }
```

That is fine for a greeting. What nobody else may see has to be decided by the server, because everybody can change what runs in their own browser.

- The role "All users" is not named, because `signedIn` says the same.
- Without sign-in, `name` and `email` are `null` and `roles` is empty. A link to `/signin?next=/s/plants/` lets people sign in and brings them back.
- If somebody renames a role in the Workbench, the page gets the new name.
- **On a page without sign-in, strangers can send anything.** Show what they typed only as text (`textContent`), never as HTML.

## Publish

All ways lead to the same place, and each makes a new version:

1. **Workbench → Sites → + Upload ZIP file.**
2. **Inbox:** put the ZIP file into `data/inbox`, for example over a network drive. DomusPagina puts it online as soon as it is complete, or shows it first, as chosen under **Workbench → Settings → Inbox**. **Workbench → Sites → Look for new versions** looks at once and says what it found.
3. **Inbox folder:** put the folder itself there and press "Take over" in the Workbench.
4. **AI assistant:** `publish_files` sends only the changed files; `upload_link` gives an address for a whole ZIP file, good once and for ten minutes: `curl -T plants.zip "<link>"`.

Every step is in **Workbench → Log**: looked, found, loaded, online or refused, with the reason in the details.

A ZIP file may be 50 MB, unpacked 100 MB and 2,000 files.

## What keeps the pages apart

The server of a page runs as a process of its own behind Node's permission model: it reads only its own version and its data, starts no other programs and does not see the settings of other pages or DomusPagina's database. It may use the network, because most pages fetch something.

This protects against mistakes, not against hostile code: all pages share one address, so the script of one page could call another page, or DomusPagina itself, in the name of the person who looks at it. The roles do not protect against that either. **Publish only pages whose code you trust.**

A website at any other address, also at another port of the same server, cannot change anything in the name of a signed-in person: DomusPagina takes changes only from its own address. The port for the home network counts as an address of its own.
