# Publish and go back

**English** · [Deutsch](publish.de.md)

Every way of publishing makes a new version. If the site has a server, the new version takes over only once it answers; until then, and if it does not start, the old one stays online.

![A site in the Workbench with its settings and versions](images/sites-en.png)

## Three ways for people

**In the browser.** **Workbench → Sites → Upload ZIP file.** The quickest way for a single file.

**Through the inbox.** Put the ZIP file into the folder `data/inbox`, for example over a network drive. DomusPagina looks every few seconds and takes the file once it is copied completely. Afterwards it is in `inbox/done`, or in `inbox/failed` with a text file beside it that says why.

**As a folder in the inbox.** Put the folder itself there. A folder is never taken by itself: press **Take over** in the Workbench under **Sites**.

An assistant has two more ways: [The assistant](assistant.md).

## Look for new versions

**Workbench → Sites → Look for new versions** looks into the inbox at once and says what it found, also when there was nothing.

## Go back

Open the site in the Workbench. Under **Versions** are the last ten, with date and where each came from. Press **Go back to this**, and that version is online again.

What the site has saved itself stays as it is: going back changes the files, not the data. If a new version has rebuilt its database, the older one may not understand it.

## Settings of a site

If a site needs an address or a key, its page in the Workbench has the part **Settings**. Fill it in and press **Save and restart**.

- Settings belong to the site, not to a version. They stay when you publish or go back.
- **Secret** settings are stored encrypted and never shown again. The field then says "saved, stays hidden". To change one, type the new value.
- As long as a needed one is missing, the site does not start and says **settings missing**.

## Restart and remove

- **Restart** starts the current version again, for example when a site hangs.
- **Remove site** deletes it **for good, with all versions and data**. The Workbench asks once more before it does.

## Limits

A ZIP file may be 50 MB, unpacked 100 MB and 2,000 files. The server of a site has 256 MB of memory and 20 seconds to answer when it starts.
