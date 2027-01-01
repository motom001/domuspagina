# System health and maintenance

**English** · [Deutsch](maintenance.de.md)

For the person who runs DomusPagina: see how the server is doing, and close DomusPagina for a while when you work on it.

## How is the server doing?

**Workbench → System health** shows:

- **Load:** CPU, memory and network of the container, with the last hour.
- **The whole server,** as far as the container can see it.
- **Processes:** DomusPagina and the small servers of the sites (each named `node`), with their CPU and memory. So you see when one of them takes too much.
- **Storage:** how full the folders `data` and `backup` are. DomusPagina warns you on the overview before one is full; you choose from when.

![System health in the Workbench](images/health-en.png)

## Close DomusPagina for a while

Before an update or a restore nobody should be working at the same time. That is what **maintenance mode** is for. Type its name into the search, or show it in the navigation under **Customise Workbench**.

1. Write a short text for everyone, if you like, and choose the start and the expected end.
2. Press **Announce maintenance**. Everyone who is signed in sees a bar with a countdown.
3. At the start everyone but you is signed out. Sites without sign-in, also those at home, say that DomusPagina is being maintained. AI assistants and upload links are turned away, and new files wait in the inbox.
4. Press **End maintenance** when you are done. The mode also stays on over a restart.

**Lock right now** skips the announcement, for example when a device with a sign-in was lost.
