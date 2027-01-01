# Your first site

**English** · [Deutsch](first-site.de.md)

In five minutes from an empty folder to a tile under **Apps**. You need a text editor and an account that may manage DomusPagina.

## 1. Make a folder

```text
bins/
├── site.json
└── public/
    └── index.html
```

`site.json` says what the site is called:

```json
{
  "id": "bins",
  "name": "Bin calendar",
  "description": "Which bin goes out tomorrow"
}
```

`public/index.html` is the page itself:

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <title>Bin calendar</title>
  <h1>Tomorrow: paper</h1>
</html>
```

## 2. Make a ZIP file

Compress the folder: on Windows right-click → **Compress to ZIP file**, on a Mac right-click → **Compress**. It does not matter whether the folder itself or only its content is in the ZIP file.

## 3. Upload it

Open **Workbench → Sites → + Upload ZIP file** and pick the file. A moment later the site is in the list, and everyone with an account sees the tile **Bin calendar** under **Apps**. It opens at home; for the way there is the switch [Publish externally](roles.md#internal-and-external).

![The area Sites in the Workbench, with a site open](images/sites-en.png)

## 4. Change something

Change `index.html`, make the ZIP file again and upload it the same way. The `id` in `site.json` tells DomusPagina that it is the same site: it becomes version 2. **Keep the `id`**; with another one you get a second site.

## What comes next

- **Addresses inside the page are relative:** write `style.css` or `images/bin.png`, not `/style.css`, because the site lives under `/s/bins/`.
- **Save something or fetch something?** Then the site needs a small server. [How a site is built](../sites.md#with-a-server) shows one with a database.
- **Something to fill in,** such as an address or a key? List it under `settings`, never write it into the files. See [Settings of a site](publish.md#settings-of-a-site).
- **Only publish code you trust.** All sites share one address. Why that matters: [What keeps the pages apart](../sites.md#what-keeps-the-pages-apart).
