# Roles and rights

**English** · [Deutsch](roles.de.md)

A **role** is a group of users, such as "Parents" or "Kids". Under **Rights** you choose for every site which roles may open it, at home and from outside. DomusPagina only decides whether somebody gets in; what a person may do inside a site is up to the site.

## Make a role

![The page Roles with the users of one role](images/roles-en.png)

1. **Workbench → Roles → + Role**, enter a name, then **Create role**.
2. Tick who is in this role. It holds at once.

You find the same ticks on the page of each user, under **Roles for sites**.

The role **All users** is always there. Everyone with an account is in it, and nobody can be taken out.

Roles have nothing to do with managing: who may open the Workbench is still decided on the page of the user, see [Let somebody manage](people.md#let-somebody-manage).

## Internal and external

Every site has two ways in, and for each you choose whether it is published there and who may open it:

- **Internal** is your home network, through [its own port](setup.md#the-port-for-your-home-network).
- **External** is the address you use on the way, usually from the internet.

Both look alike: the same sign-in, the same apps, the same Workbench. Only the address somebody uses decides which way it is. Whoever opens the external address at home comes the external way.

The switches are on the page of each site, under **Workbench → Sites**:

![The page of a site with the switches for internal and external](images/sites-en.png)

- **Publish internally** is on for a new site, for all users.
- **Publish externally** is off for a new site, and nobody is allowed in yet. Switch it on, then choose under **Rights** who may open it.
- **What is switched off is closed for everybody,** signed in or not. Your choice of roles is kept for later.

## Choose who may open what

**Workbench → Rights** shows a table: the sites as rows, the roles as columns. Open a site with the arrow, and you see **Publication: Internal** and **Publication: External**.

![The page Rights: sites with their two ways as rows, roles as columns](images/rights-en.png)

| Field of a site | What it means                                          |
| --------------- | ------------------------------------------------------ |
| **✓**           | This role may open the site internally and externally. |
| dashed **I**    | Only internally.                                       |
| dashed **E**    | Only externally.                                       |
| **–**           | Not at all, unless another role allows it.             |

- **A click on the site** sets every way it is published on. **A click below it** sets only that one.
- **A tick without a green field** is there already through **All users** or **Without sign-in**, so there is nothing to change.
- **A pale row** is a way the site is not published on.
- **For some people only:** switch **All users** off for the site, then switch the roles on.
- **It holds for everyone, for you too.** If you may manage, you can always change the table.
- Your choice stays when a new version comes. If you remove a site and publish it again later, it starts from the beginning.
- Whoever may open a site on neither way does not see its tile, and its address answers as if there were no such site.

**Example:** the tablet in the hallway shows a site without sign-in, and on the way only one person may open it. Switch on both ways. At **Internal**, tick **Without sign-in**; at **External**, tick only the role of that person. Enter the internal address on the tablet; it is on the page of the site.

## Open a site without sign-in

The last column, **Without sign-in**, is off on both ways until you switch it on.

**Internally**, everybody in your home network then opens the site, guests in the same network too.

**Externally**, DomusPagina asks once more, because then **everybody who can reach the address** opens the site. If your DomusPagina can be reached from the internet, that means strangers too. Your other sites stay closed.

Before you do it, look at three things:

1. **Nothing private in it.** Everything in the folder `public` can be read, and everything the server of the site answers.
2. **Best are sites that only show something.** All sites share one address with DomusPagina. If strangers can type something in and the site shows it without a check, their text can run as a program in your browser when you look at the site, and act with your sign-in. Forms for strangers need a site that shows such text only as text.
3. **Leave the cache of the proxy off.** In Nginx Proxy Manager this is **Cache Assets**. It could hand out pictures and other files of closed sites without a sign-in.

Only a person can switch this on, not the AI assistant. But the AI assistant can publish a new version of a site that is open already, and strangers see it at once.

## What a site learns about its visitor

Every site you open can learn who you are: **name, e-mail address, roles** and whether you are signed in. That holds for all sites, also those from the AI assistant, so publish only sites you trust. Of people without sign-in a site only learns that they are not signed in. How a site reads it: [How a page is built](../sites.md#who-is-there).
