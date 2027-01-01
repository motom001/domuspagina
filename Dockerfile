# DomusPagina as an image: docker build -t domuspagina . Run it with docker-compose.yml.

FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY public public
COPY shared shared
COPY server server
COPY src src
# From the image workflow of basis-app: every image has its own version, so an open page notices a new one.
ARG APP_VERSION=""
RUN VITE_VERSION="$APP_VERSION" npm run build \
  && npm prune --omit=dev --no-audit --no-fund \
  && npx --no-install basis-notices --app-name DomusPagina --out THIRD-PARTY-NOTICES.txt

# Node.js on Alpine, upgraded and checked by basis-app for the whole family, with the licence texts of its parts in
# /usr/share/licenses. Dependabot brings each new one.
FROM ghcr.io/motom001/basis-app-node:26@sha256:9b8a04870c8fdbbd76c45570794ddfd139f1a2104a514aa77ab04663c84e5d77
# Who this app is, for apps such as DomusVigil that show containers. The id never changes; the package in CustosHome
# has the same one.
LABEL de.basis-app.schema="1" \
      de.basis-app.id="domuspagina" \
      org.opencontainers.image.title="DomusPagina" \
      org.opencontainers.image.description="One container for all the small pages of a home" \
      org.opencontainers.image.source="https://github.com/motom001/domuspagina" \
      org.opencontainers.image.licenses="Apache-2.0"
ENV NODE_ENV=production DOMUSPAGINA_PORT=3000 DOMUSPAGINA_DATA_DIR=/data \
    DOMUSPAGINA_BACKUP_DIR=/backup DOMUSPAGINA_BACKUP_MOUNTED=yes NODE_NO_WARNINGS=1
WORKDIR /app
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
# The licence of DomusPagina and the notices of the npm packages; those of the page are in dist/third-party-notices.txt.
COPY --from=build /app/THIRD-PARTY-NOTICES.txt ./
COPY LICENSE package.json ./
COPY public public
# The manual, for the search of the Workbench.
COPY docs docs
COPY shared shared
COPY server server
RUN rm -f server/*.test.ts shared/*.test.ts && mkdir -p /data /backup && chown node:node /data /backup
ARG APP_VERSION=""
ARG APP_COMMIT=""
ARG APP_BUILT=""
ENV DOMUSPAGINA_VERSION=$APP_VERSION DOMUSPAGINA_COMMIT=$APP_COMMIT DOMUSPAGINA_BUILT=$APP_BUILT
# /backup is no volume on purpose: an anonymous one would be lost, and the Workbench says when none is mounted.
VOLUME /data
# 3001 is only for the home network: sites that are open there without sign-in. Never forward it to the internet.
EXPOSE 3000 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD ["sh", "-c", "wget -q -O /dev/null http://127.0.0.1:$DOMUSPAGINA_PORT/api/status || exit 1"]
# Starts as root only to find the user of the data folder, then drops root before the app runs.
CMD ["node", "server/launch.ts"]
