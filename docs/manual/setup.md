# Set up

**English** · [Deutsch](setup.de.md)

For the person who runs DomusPagina. You need a computer with Docker that is always on, such as a NAS, and a reverse proxy with https in front if people should reach it by name.

## Start it

1. Make a folder for DomusPagina and put [docker-compose.yml](../../docker-compose.yml) into it.
2. Make the folder `data` beside it. The container runs as the owner of this folder, so make it as the user who should be able to put files into it later.
3. In the compose file, set `DOMUSPAGINA_PUBLIC_URL` to the address people will use, such as `https://pages.example.org`, and `DOMUSPAGINA_ADMIN_EMAIL` to your own e-mail address.
4. Start it and read the first password:

   ```sh
   docker compose up -d
   docker compose logs domuspagina
   ```

5. Sign in and change the password under **My account → Security**. The first password is in the log only once.

## Put the reverse proxy in front

Forward the address to port `3000` of the container, with https. Three things to look at:

- **Large files:** the proxy has to let uploads of up to 50 MB through (nginx: `client_max_body_size 50m`).
- **No cache for files:** leave **Cache Assets** in Nginx Proxy Manager off, or files of closed sites could be handed out without a sign-in.
- **The address has to be the same** as in `DOMUSPAGINA_PUBLIC_URL`. Invitation links and the assistant's address are made from it.

The example compose file opens the port only for the machine itself (`127.0.0.1`). If your proxy runs on another machine or in a container, put both into the same Docker network or change that line.

## Settings

Every setting is optional and starts with `DOMUSPAGINA_`:

| Setting       | Default                 | What it is                                 |
| ------------- | ----------------------- | ------------------------------------------ |
| `PUBLIC_URL`  | `http://localhost:3000` | The address people use                     |
| `ADMIN_EMAIL` | `admin@example.org`     | The first account, made on the first start |
| `PORT`        | `3000`                  | The port                                   |
| `DATA_DIR`    | `/data`                 | Database, server key, sites                |
| `SITES_DIR`   | `sites` in the data     | The sites with their versions and data     |
| `INBOX_DIR`   | `inbox` in the data     | Where new ZIP files are dropped            |
| `TRUST_PROXY` | `auto`                  | Whose `X-Forwarded-For` counts             |

## Update

```sh
docker compose pull
docker compose up -d
```

Your sites and accounts stay in `data`. Sites are not reachable for a moment while the container restarts. Open pages of DomusPagina show a bar at the top while the server is away, and one with **Reload page** once the new version runs.

## Back up

Everything is in the folder `data`: accounts, sites with their versions and data, and the server key. **Back it up as a whole.** Without the file `server.key` the secret settings of your sites cannot be read any more.

For a copy that is certain to be consistent, stop the container for that moment:

```sh
docker compose stop
# copy the folder data
docker compose start
```

To restore, stop the container, put the copied folder back in its place and start again.
