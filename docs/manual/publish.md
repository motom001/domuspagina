# Publish and go back

**English** · [Deutsch](publish.de.md)

Every way of publishing makes a new version. If the site has a server, the new version takes over only once it answers; until then, and if it does not start, the old one stays online.

![A site in the Workbench with its switches and versions](images/sites-en.png)

## Three ways for people

**In the browser.** **Workbench → Sites → + Upload ZIP file.** The quickest way for a single file.

**Through the inbox.** Put the ZIP file into the folder `data/inbox`, for example over a network drive. DomusPagina looks every few seconds and puts the file online once it is copied completely, or shows it first and waits: [you choose](#at-once-or-show-it-first). Afterwards it is in `inbox/done`, or in `inbox/failed` with a text file beside it that says why.

**As a folder in the inbox.** Put the folder itself there. A folder is never taken by itself: press **Take over** in the Workbench under **Sites**.

An AI assistant has two more ways: [AI assistants](assistant.md).

## At once, or show it first

**Workbench → Settings → Inbox** says what happens with a new ZIP file in the inbox:

- **Put it online at once** is the default.
- **Show it first and wait:** the site gets the mark **New version** in the list, and a notice is on the overview. Press **Put online** when it suits you. A new site shows under **Waiting in the inbox**; click it to see what it is. Until then the ZIP file stays in `data/inbox`; if you do not want it, delete it there.

![The page Inbox in the Workbench](images/inbox-en.png)

Each site can have a choice of its own: open it under **Sites** and choose under **New versions from the inbox**. If you switch to "at once", files that are waiting go online too. If several files wait for one site, they go online from the oldest to the newest.

A broken ZIP file is refused at once in both cases. What the AI assistant publishes and what you upload in the browser goes online at once, unless the site is [offline](#restart-take-offline-and-remove).

## Look for new versions

**Workbench → Sites → Look for new versions** looks into the inbox at once and says what it found, also when there was nothing.

## Go back

Open the site in the Workbench. Open the part **Versions**: there are the last ten, with date and where each came from. Press **Go back to this**, and that version is online again.

On the disk they are in the data folder under `sites/<id>/versions`. This is no backup, because everything is in the same data folder: [how to back up DomusPagina](backup.md).

What the site has saved itself stays as it is: going back changes the files, not the data. If a new version has rebuilt its database, the older one may not understand it.

## Settings of a site

If a site needs an address or a key, its page in the Workbench has the part **Settings**. Fill it in and press **Save and restart**.

- Settings belong to the site, not to a version. They stay when you publish or go back.
- **Secret** settings are stored encrypted and never shown again. The field then says "saved, stays hidden". To change one, type the new value.
- As long as a needed one is missing, the site does not start and says **settings missing**.

## Restart, take offline and remove

- **Restart** starts the current version again, for example when a site hangs. A site of files only has no server, so there is nothing to restart.
- **Take offline** stops the site without deleting anything. It is gone from the apps, and its address opens for nobody, also not for you and not without sign-in. Versions, data, settings and rights stay. **Put online** brings it back.
- **Remove site** deletes it **for good, with all versions and data**. The Workbench asks once more before it does.

A site that is offline stays offline, also when DomusPagina restarts. New versions from the inbox, from an upload or from the AI assistant are only stored; the AI assistant cannot put it online. **Put online** then starts the current version. If it does not start, the site stays offline and the page says why. If you want an older version instead, press **Go back to this** first.

If a ZIP file waits in the inbox for a site that is offline, its button is **Take over** instead of **Put online**: it stores the version, and the site stays offline.

## Limits

A ZIP file may be 50 MB, unpacked 100 MB and 2,000 files. The server of a site has limits for memory, CPU, time and its data: [Limits of a server](../sites.md#limits-of-a-server).
