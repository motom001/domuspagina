# The assistant

**English** · [Deutsch](assistant.de.md)

An AI assistant can build sites and publish them. It reaches DomusPagina through [CustosHome](https://github.com/motom001/custoshome), which asks you before each change.

## Connect it

1. **Workbench → Assistant → Create key.** A block of text appears. **It is shown only now.**
2. Copy the block into the settings of the DomusPagina package in CustosHome.

Treat the key like a password: never paste it into a chat. If it got into the wrong hands, press **Create new key, the old one stops**. When your sign-in is a while ago, DomusPagina asks you to confirm it is you before it makes a new key or removes one.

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

The link for a ZIP file works once and for ten minutes. You enter secret values yourself, in the Workbench: [Settings of a site](publish.md#settings-of-a-site).

Everything the assistant does is in **Workbench → Log**, and each version says **from the assistant** or **through an upload link**.
