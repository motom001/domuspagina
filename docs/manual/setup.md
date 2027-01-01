# Set up

**English** · [Deutsch](setup.de.md)

For the person who runs DomusPagina. You need a computer with Docker that is always on, such as a NAS, and a reverse proxy with https in front if people should reach it by name.

## Start it

1. Make a folder for DomusPagina and put [docker-compose.yml](../../docker-compose.yml) into it.
2. Make the folders `data` and `backup` beside it (`backup` best on another disk, see [Back up](backup.md)). The container runs as the owner of `data`, so make both as the user who should be able to put files into it later.
3. In the compose file, set `DOMUSPAGINA_PUBLIC_URL` to the address people will use, such as `https://pages.example.org`.
4. Start it:

   ```sh
   docker compose up -d
   ```

5. Open the address in the browser right away. DomusPagina asks for the language and your own account and shows everything once more; with **Set up now** you are signed in.

**Whoever opens the fresh DomusPagina first sets it up** and becomes its admin. So do it right after the start, best before the address can be reached from the internet. Once there is an account, the assistant is closed for good.

![The assistant of the first start](images/first-start-en.png)

## Put the reverse proxy in front

Forward the address to port `3000` of the container, with https. Three things to look at:

- **Large files:** the proxy has to let uploads of up to 50 MB through (nginx: `client_max_body_size 50m`).
- **No cache for files:** leave **Cache Assets** in Nginx Proxy Manager off, or files of closed sites could be handed out without a sign-in.
- **The address has to be the same** as in `DOMUSPAGINA_PUBLIC_URL`. Invitation links and the AI assistant's address are made from it.

The example compose file opens the port only for the machine itself (`127.0.0.1`). If your proxy runs on another machine or in a container, put both into the same Docker network or change that line.

## The port for your home network

Port `3001` is the way in from home. It shows the same as port `3000`, with the same accounts; the port only decides whether a visit counts as [internal or external](roles.md#internal-and-external). A new site opens on port `3001` at first, and through the reverse proxy only once you publish it externally.

- **Open it at home:** the example compose file does so with `"3001:3001"`. If the container has an address of its own in your network, there is nothing to do. The address is then `http://<address of DomusPagina at home>:3001`.
- **Never forward it to the internet,** neither in the router nor in the reverse proxy. The proxy only gets port `3000`.
- **Without a certificate** everything goes through your network unencrypted, passwords too. If you do not trust everybody in it, [switch https on](#another-port-and-https-at-home).
- **You want only one port?** Set `DOMUSPAGINA_HOME_PORT` to `off`. Every visit then counts as external, and you publish each new site externally by hand.

DomusPagina goes by the port a request arrives at, not by what the request says about itself. As a second lock it refuses on port `3001` whatever comes from an address outside the home network, or carries the marks of a proxy, and names it in the log. A forward that hides both, such as a stream in Nginx Proxy Manager, cannot be noticed.

### Another port, and https at home

Both ports are settings: `DOMUSPAGINA_PORT` for the reverse proxy, `DOMUSPAGINA_HOME_PORT` for the home network. With `80`, or `443` and a certificate, nobody has to type a port. For https, mount a folder with your certificate, a wildcard one works too:

```yaml
environment:
  DOMUSPAGINA_HOME_PORT: 443
  DOMUSPAGINA_HOME_CERT: /certs/fullchain.pem
  DOMUSPAGINA_HOME_KEY: /certs/privkey.pem
  DOMUSPAGINA_HOME_URL: https://home.example.org
volumes:
  - ./certs:/certs:ro
```

- **Mount the folder, not the single files,** or a renewed file is not seen in the container. DomusPagina looks every minute and takes a renewed certificate over without a restart.
- **The owner of `data` must be able to read both files,** because the container runs as that user.
- **A certificate holds for names, not for an IP address.** Give DomusPagina a name in the DNS of your home network that points to its address at home, and use that name on the tablet.
- **Never without encryption:** if the certificate cannot be used at the start, the home port stays closed. If a renewed one is broken, the one before stays. The log says why, and port `3000` goes on in both cases.
- **Port not allowed?** Docker lets containers with a network of their own use `80` and `443` without root. If the log says `EACCES`, add `sysctls: ["net.ipv4.ip_unprivileged_port_start=0"]` to the service.

## Settings

Every setting is optional and starts with `DOMUSPAGINA_`:

| Setting        | Default                 | What it is                                                                        |
| -------------- | ----------------------- | --------------------------------------------------------------------------------- |
| `PUBLIC_URL`   | `http://localhost:3000` | The address people use                                                            |
| `PORT`         | `3000`                  | The port for the reverse proxy                                                    |
| `HOME_PORT`    | `3001`                  | The port for the home network, `off` for none                                     |
| `HOME_CERT`    | none                    | File with the certificate for that port; with it, https only                      |
| `HOME_KEY`     | none                    | File with its private key                                                         |
| `HOME_URL`     | none                    | The address of that port, for links from outside                                  |
| `DATA_DIR`     | `/data`                 | Database, server key, sites                                                       |
| `SITES_DIR`    | `sites` in the data     | The sites with their versions and data                                            |
| `SITE_DATA_MB` | `1024`                  | How many MB a site may keep in its data folder                                    |
| `INBOX_DIR`    | `inbox` in the data     | Where new ZIP files are dropped                                                   |
| `BACKUP_DIR`   | `/backup`               | Where the backups go                                                              |
| `LOG_LEVEL`    | `info`                  | How much the log tells until you choose it in the Workbench; `debug` for 24 hours |
| `TRUST_PROXY`  | `auto`                  | Whose `X-Forwarded-For` counts                                                    |

## Update

```sh
docker compose pull
docker compose up -d
```

Your sites and accounts stay in `data`. Sites are not reachable for a moment while the container restarts. Open pages of DomusPagina show a bar at the top while the server is away, and one with **Reload page** once the new version runs. **Workbench → Versions** looks for a newer one when you press the button; it then asks GitHub, endoflife.date and npm.

**When you require two-factor sign-in** and come from a version before 0.10.0: whoever has no second factor yet sets it up right after the update, also when signed in already. Only somebody who signed in before you switched the requirement on can go on until their next sign-in. An admin cannot be locked out: the page for setting it up lets them switch the requirement off for admins.

## Back up

DomusPagina backs itself up into the folder you mount as `/backup`. How to switch it on and restore something: [Back up and restore](backup.md).
