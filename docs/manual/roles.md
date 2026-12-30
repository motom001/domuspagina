# Roles and rights

**English** · [Deutsch](roles.de.md)

A **role** is a group of users, such as "Parents" or "Kids". Under **Rights** you choose for every site which roles may open it. DomusPagina only decides whether somebody gets in; what a person may do inside a site is up to the site.

## Make a role

![The page Roles with the users of one role](images/roles-en.png)

1. **Workbench → Roles → + Role**, enter a name, then **Create role**.
2. Tick who is in this role. It holds at once.

You find the same ticks on the page of each user, under **Roles for sites**.

The role **All users** is always there. Everyone with an account is in it, and nobody can be taken out.

Roles have nothing to do with managing: who may open the Workbench is still decided on the page of the user, see [Let somebody manage](people.md#let-somebody-manage).

## Choose who may open what

**Workbench → Rights** shows a table: the sites as rows, the roles as columns. Click a field to change it.

![The page Rights: sites as rows, roles as columns](images/rights-en.png)

| Field           | What it means                                              |
| --------------- | ---------------------------------------------------------- |
| green, **Yes**  | This role may open the site.                               |
| framed, **No**  | It may not, unless another role allows it.                 |
| dashed, **Yes** | All users or Without sign-in already allows it.            |
| yellow, **Yes** | The site is open without sign-in, at home or to everybody. |

- **For some people only:** switch **All users** off for the site, then switch the roles on.
- **It holds for everyone, for you too.** If you may manage, you can always change the table.
- A **new site** starts open to all users, and never without sign-in. After that your choice stays, also when a new version comes. If you remove a site and publish it again later, it starts from the beginning.
- Whoever may not open a site does not see its tile, and its address answers as if there were no such site.

## Open a site at home only

For a tablet in the hallway there is the column **Without sign-in, at home only**. It is off for every site until you switch it on. The site then has a second address, which works only in your home network:

`http://<address of DomusPagina at home>:3001/s/<site>/`

- **At home** everybody opens the site there without sign-in, guests in the same network too.
- **From the internet** nothing changes: the usual address still asks for a sign-in, also when you use it at home. So enter the address with `3001` on the tablet.
- **Nobody is signed in there.** The site learns no name, and nothing else of DomusPagina can be reached.

Another port, https and a name instead of the number: [Another port, and https at home](setup.md#another-port-and-https-at-home). If the address does not answer, port `3001` is not open yet: [The port for your home network](setup.md#the-port-for-your-home-network).

## Open a site without sign-in

The last column, **Without sign-in**, is off for every site until you switch it on. DomusPagina asks once more, because then **everybody who can reach the address** opens the site. If your DomusPagina can be reached from the internet, that means strangers too. Your other sites stay closed.

Before you do it, look at three things:

1. **Nothing private in it.** Everything in the folder `public` can be read, and everything the server of the site answers.
2. **Best are sites that only show something.** All sites share one address with DomusPagina. If strangers can type something in and the site shows it without a check, their text can run as a program in your browser when you look at the site, and act with your sign-in. Forms for strangers need a site that shows such text only as text.
3. **Leave the cache of the proxy off.** In Nginx Proxy Manager this is **Cache Assets**. It could hand out pictures and other files of closed sites without a sign-in.

Only a person can switch this on, not the assistant. But the assistant can publish a new version of a site that is open already, and strangers see it at once.

## What a site learns about its visitor

Every site you open can learn who you are: **name, e-mail address, roles** and whether you are signed in. That holds for all sites, also those from the assistant, so publish only sites you trust. Of people without sign-in a site only learns that they are not signed in. How a site reads it: [How a page is built](../sites.md#who-is-there).
