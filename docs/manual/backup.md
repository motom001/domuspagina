# Back up and restore

**English** · [Deutsch](backup.de.md)

DomusPagina backs itself up, without a second container and without stopping. You need a folder of its own for that and, once, the emergency sheet.

## Set up the folder

The backups do not lie in the folder `data` but in one of their own, best on another disk. Mount it as `/backup` in the compose file:

```yaml
volumes:
  - ./data:/data
  - ./backup:/backup
```

Create the folder as the same user as `data`. Nothing more is needed, no `chmod 777` either. Then run `docker compose up -d`. When the folder is missing or DomusPagina may not write to it, **Workbench → Backup** says so.

## Switch it on

1. Open **Workbench → Backup** and press **Download emergency sheet**. You confirm once more that it is you.
2. Print the sheet or keep it somewhere safe, but not on the same device and not with the backups. The key stands on it. **Without it no backup can be opened when the device is broken.**

After that the first backup is made at once and restored as a test. From then on one runs every night at 02:00. 7 daily, 4 weekly and 3 monthly ones stay. You change time and number on the same page.

![The page Backup in the Workbench](images/backup-en.png)

## What is in it

- **Accounts, roles, rights and all settings,** the secret settings of the sites too.
- **All sites** with their versions and everything they have saved themselves. SQLite databases of running sites are copied through SQLite, whatever the file is called, so that the copy is consistent.

Not in it are the server key (it stands on the emergency sheet), the folder `inbox` and the technical log.

Every backup is encrypted. The sites and the AI assistant cannot get at the backups.

## Whether it is any good

Every Sunday at 04:00 DomusPagina restores the newest backup as a test and cleans up afterwards. The running sites are not touched. The traffic light on the overview of the Workbench shows the result. When a backup fails, a notice says so there.

## Restore

1. At the bottom of **Workbench → Backup** choose the backup, look at the comparison and confirm.
2. DomusPagina backs up the current state first. The sites cannot be reached meanwhile.
3. Then DomusPagina starts again by itself. Sign in with the account from the time of the backup.

When something goes wrong, everything stays as it was. For the new start the container needs `restart: unless-stopped`, as in the example.

### On a new device

1. Set up DomusPagina anew and sign in.
2. Copy the file ending in `.backup` into the folder for the backups. You can also upload smaller files on the page; your reverse proxy sets the limit.
3. Restore it as above. DomusPagina asks for the key from the emergency sheet.

Download a new emergency sheet afterwards.

## The emergency code

The sheet also carries an emergency code. With it you set a new password at `/emergency` when nobody can get in any more. It works once and only from the home network. A new sheet ends the code on the old one; the key stays the same.
