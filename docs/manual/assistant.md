# AI assistants

**English** · [Deutsch](assistant.de.md)

An AI assistant can build sites and publish them. It reaches DomusPagina through [CustosHome](https://github.com/motom001/custoshome), which asks you before each change, or [directly](#connect-it-without-custoshome); then DomusPagina can ask.

## Connect it

1. **Workbench → AI assistants → + Key.** A block of text appears. **It is shown only now.**
2. Copy the block into the settings of the DomusPagina package in CustosHome.

![The area AI assistants with the address and the key](images/assistant-en.png)

Treat the key like a password: never paste it into a chat. If it got into the wrong hands, press **Renew key**; the old one stops at once. When your sign-in is a while ago, DomusPagina asks you to confirm it is you before it makes a new key or removes one.

## Connect it without CustosHome

An AI assistant that speaks MCP can also use the key directly, at `<address>/mcp`.

**Switch on "DomusPagina asks before each change" first**, under **Workbench → AI assistants**. Every change then takes two steps:

1. The AI assistant gets a preview: which files are new, changed or removed, and which version is replaced. Nothing has happened yet.
2. It shows you the preview. After your yes it calls again, and only then the change happens. That works once, within five minutes, and only for exactly what the preview said.

DomusPagina cannot see whether the AI assistant really asked you. So let an AI assistant connect directly only if it shows you its calls before they run. CustosHome is stricter: it asks you itself, on your phone.

Leave the switch **off for CustosHome**. Otherwise you are asked twice, and handing over a ZIP file does not work.

## What you can ask for

- "Make a page that shows which bin goes out tomorrow, and publish it."
- "Change the heading on the plants page to green."
- "Why does the plants page not start?"
- "Go back to the version from yesterday."

## What it can and cannot do

| It can                                           | It cannot                                                  |
| ------------------------------------------------ | ---------------------------------------------------------- |
| list sites, read their files and what they wrote | read secret settings                                       |
| publish changed files as a new version           | change settings                                            |
| get a link for a whole ZIP file                  | remove a site                                              |
| restart a site, go back to an earlier version    | see or change accounts                                     |
|                                                  | take a site offline or put it online again                 |
|                                                  | change roles, where a site is published or who may open it |

Each tool says whether it reads or writes, so an AI assistant app can tell them apart. Listing and reading are never asked about.

The link for a ZIP file works once and for ten minutes. You enter secret values yourself, in the Workbench: [Settings of a site](publish.md#settings-of-a-site).

Everything the AI assistant does is in **Workbench → Log**, and each version says **from an AI assistant** or **through an upload link**.
