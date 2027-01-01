# When something goes wrong

**English** · [Deutsch](problems.de.md)

Two places tell you most: **Workbench → Log** has every step of DomusPagina, with the reason in the details of an entry. **What the site wrote**, at the bottom of a site's page, has what its own server said.

![The log in the Workbench with an entry open](images/log-en.png)

The log also tells who signed in and who changed what. It lies in the folder `data/log`, so a restart does not empty it, and keeps a week. Under **Workbench → Logging** you choose how much is written, where and for how long, and whether it also goes to a log server. It is not part of the backup.

## Somebody reported an error

Everyone can send **Report an error** from the menu under their name: what happened, with a picture if they like. The page adds the version, the browser and the pages opened last. You find the reports under **Workbench → Errors**, together with errors DomusPagina noticed itself, and a notice on the overview. Press **Mark as done** once it is dealt with.

## My ZIP file was refused

The message names the reason. The usual ones:

| Message                                           | What to do                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `site.json is missing at the top …`               | `site.json` has to be at the top of the ZIP file or in the one folder it holds, not deeper. |
| `site.json is not valid JSON.`                    | Often a comma too many or a missing quotation mark.                                         |
| `"id" needs lower-case letters …`                 | Only `a` to `z`, digits and `-`, starting with a letter, at most 40 characters.             |
| `site.json starts "…", but that file is missing.` | The file named under `start` is not in the ZIP file, or is spelled differently.             |
| `The file name "…" is not allowed.`               | No hidden files (starting with a dot) and none of these characters: `: * ? " < > \|`        |
| `The ZIP file is too large.`                      | At most 50 MB, unpacked 100 MB and 2,000 files.                                             |

## Nothing happens with my file in the inbox

- Press **Look for new versions**; it says what is there.
- Has the site the mark **New version**? Then the file waits until you press **Put online**: [At once, or show it first](publish.md#at-once-or-show-it-first).
- Does the name end in `.zip`? Is the file in `inbox` itself, not in a folder below it?
- Look into `inbox/failed`: a text file beside the ZIP file says why it was refused.
- A folder waits until you press **Take over**.

## The site does not start

If there was a version before, it stays online in the meantime. Open **What the site wrote**.

- **It does not answer in time:** the server has to listen on the port in `SITE_PORT`, at `127.0.0.1`, within 20 seconds.
- **It may not read or write something:** a site reads only its own files and writes only to the folder in `SITE_DATA`.
- **A package is missing:** nothing is installed. What the server needs has to be in the ZIP file.

## A site says "Not open to you"

- **Only from outside?** A new site is published internally only. Open it in the Workbench and switch on **Publish externally**, then choose under **Rights** who may open it: [Internal and external](roles.md#internal-and-external).
- **At home too?** Look at the address. With the external address you come from outside, also when you are at home.
- **The address for home does not answer?** Port `3001` is not open yet: [The port for your home network](setup.md#the-port-for-your-home-network).

## The site was stopped

Then it went over one of its [limits](../sites.md#limits-of-a-server). **What the site wrote** says which one.

- **It kept the CPU busy:** mostly an endless loop. It starts again by itself after a few minutes. If it happens again, go back to the version before.
- **Its data folder holds too much:** clear `data/sites/<id>/data`, or allow more with `DOMUSPAGINA_SITE_DATA_MB`. Then press **Restart**.

## The page opens, but without pictures or styles

The addresses start with `/`. Write them relative: `style.css` instead of `/style.css`.

## Uploads stop with an error 413

The reverse proxy lets only small files through. Raise its limit to 50 MB: [Set up](setup.md#put-the-reverse-proxy-in-front).

## An invitation link leads nowhere

`DOMUSPAGINA_PUBLIC_URL` is not the address people use. Correct it, restart the container and make a new link.

## I forgot my password

Somebody who manages can give you a password link. If that is you, a file in the folder `data` helps: [how to get back in](people.md#i-manage-domuspagina-and-forgot-my-password).

## I still do not get any further

Look through the [reported problems](https://github.com/motom001/domuspagina/issues) or report a new one. Everything there is public: leave out names, addresses, passwords and keys. For a security hole, use the way described in [SECURITY.md](../../SECURITY.md).
