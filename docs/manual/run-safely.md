# Run DomusPagina safely

**English** · [Deutsch](run-safely.de.md)

For the person who runs DomusPagina. This page says what it may do and what happens to the data, so that you can decide how to protect it.

## What DomusPagina may do

| Who or what                 | May                                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DomusPagina itself**      | read and write the folders `data` and `backup`, and read the folder with your certificate if you mount one. It runs without root and changes nothing in other systems.                                  |
| **The server of a site**    | read its own version and its settings, write its own data folder, and use the network, your home network too. It starts no other programs and sees neither other sites nor the database of DomusPagina. |
| **Somebody who may manage** | everything in their areas of the Workbench: publish and remove sites, set who may open them, manage accounts.                                                                                           |
| **An AI assistant**         | only with the key from the Workbench: read, publish and restart sites and go back to an earlier version. What it cannot do: [AI assistants](assistant.md#what-it-can-and-cannot-do).                    |

**Publish only sites whose code you trust.** They share an address with DomusPagina, so the script of a site could act in the name of whoever looks at it: [What keeps the pages apart](../sites.md#what-keeps-the-pages-apart).

## Which data lies in it

Everything lies in the folder `data`, and whoever has this folder has everything:

- **Accounts:** names, e-mail addresses, pictures, passwords only as a check value, sign-ins with address and browser.
- **Sites:** their files, the last ten versions, and what they have saved themselves. How sensitive that is depends on the site.
- **Secret settings of the sites:** sealed with the server key. The file `server.key` lies in the same folder.
- **Errors and reports,** with the pictures people added.
- **The log** in the folder `log`. It names accounts and what they did, and stays for 7 days. You change that under **Workbench → Logging**.

The backups lie in a folder of their own and are encrypted. Their key stands only on the emergency sheet and in `data`.

## Where data goes

DomusPagina sends nothing by itself. Something leaves it only when you want it:

- **Look for newer versions** under **Workbench → Versions** asks GitHub, endoflife.date and the npm registry, only when you press the button. They see the internet address of your server and that it is a DomusPagina asking, nothing about your sites or accounts.
- **AI assistants** get the files and the log of a site they read. With CustosHome in between it passes them on to the assistant you use there.
- **A log server,** if you enter one under **Logging**, gets every entry: over UDP and TCP unencrypted, over TLS encrypted.
- **A provider for the sign-in,** if you set one up, learns who signs in and when.
- **Sites** may fetch and send on their own. What they do stands in their code, not in DomusPagina.
- **Every site you open** learns your name, e-mail address and roles: [What a site learns about its visitor](roles.md#what-a-site-learns-about-its-visitor).

## What you can take care of

- **First start.** Whoever opens a fresh DomusPagina first becomes its admin. Set it up right after the start, before it can be reached from the internet. Should somebody have been faster, stop it, delete the folder `data` and start again: nothing is in it yet.
- **Access from outside.** Use a reverse proxy with https, and forward only port `3000` to it, never port `3001`: [Set up](setup.md). Without https, passwords travel unencrypted. Who uses a VPN needs no way in from the internet at all.
- **Sites without sign-in.** Open only what strangers may see: [Open a site without sign-in](roles.md#open-a-site-without-sign-in).
- **Sign-in.** Require a second factor or a passkey at least of everyone who may manage: [Make sign-in safer](people.md#make-sign-in-safer).
- **The key for AI assistants.** Treat it like a password, and renew it when somebody else may have seen it.
- **Backup.** Keep the folder `backup` on another disk and one more copy in a separate place, outside your home for example. Keep the emergency sheet apart from both: [Back up and restore](backup.md).
- **Updates.** Security fixes come only in the newest version: [Update](setup.md#update).
