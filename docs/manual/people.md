# People

**English** · [Deutsch](people.de.md)

Everyone with an account sees the apps that are open to them, at first all of them at home. To show an app to some people only, from outside too, or to everybody without sign-in, see [Roles and rights](roles.md). Only people with the right to manage see the Workbench.

![The area Users in the Workbench](images/people-en.png)

## Invite somebody

1. **Workbench → Users → + User**, enter name and e-mail address, then **Create and invite user**.
2. DomusPagina shows a **link**. Copy it and pass it on yourself, for example in a messenger. DomusPagina sends no e-mail, even though the page says so at this point.
3. The person opens the link and chooses a password. The link works once and for seven days.

If the link has run out, open the person under **Users** and press **Send the invitation again** under **Sign-in and security**. You get a new link.

## Somebody forgot their password

Open the person under **Users** and press **Create password link** under **Sign-in and security**. Pass the link on; it works once and for one hour. Until then the old password still holds.

## I manage DomusPagina and forgot my password

If another person who may manage can create a password link for you, that is the shortest way. Otherwise the folder `data` lets you back in. Delete nothing there, or accounts and sites are lost.

1. Make a text file with the name `RESCUE` in the folder `data`, beside `app.db`, on Windows for example with Notepad. `RESCUE.txt` works too.
2. Write only this one line into it, with the e-mail address of your account, and save:

   ```text
   EMERGENCY_ACCESS admin@example.org
   ```

3. Close the file, wait half a minute and open it again. Now there is a link in it.
4. Open the link and set a new password. It works once and for 15 minutes. Give it to nobody.

All sessions of this account end and its second factor is removed; set it up again afterwards. The file deletes itself after 15 minutes.

- **You do not remember the address:** write only `EMERGENCY_ACCESS`. This makes a new account that may manage; its address is in the file. Use it to reset your old account under **Users**, then lock the new one.
- **Nothing changes in the file:** look into the log of the container (`docker compose logs domuspagina`). It says whether the line does not fit or the container may not write the file. The file has to belong to the same user as the folder `data`.

## Let somebody manage

Open the person under **Users**, then **Roles and rights → May manage the app**, and save. They then see the Workbench and can publish and remove sites.

## Make sign-in safer

On the page **Users**, under **Sign-in protection**, you can require a second factor: for everyone who may manage, or for everyone else too. Whoever has none yet sets it up at the next sign-in.

## When somebody leaves

Open the person under **Users**, then **Access → Lock sign-in**. This ends all their sessions at once. An invitation that was never taken up can be deleted instead.
