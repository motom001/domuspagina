/**
 * `npm run dev`: one process and one address for the page and the server. Vite restarts by itself
 * when a file of the server changes, because this file imports it.
 */
import { licenceNotices } from "@basis-app/licenses/vite";
import { fromNode, toNode } from "@basis-app/server";
import { defineConfig, type Plugin } from "vite";
import { APP } from "./shared/app.ts";
import { port } from "./server/settings.ts";
import { startApp } from "./server/start.ts";

const appServer = (): Plugin => ({
  name: "app-server",
  apply: "serve",
  async configureServer(vite) {
    const { app, hint } = await startApp();
    console.log(`\n  ${APP.name}: ${hint}`);
    vite.middlewares.use((req, res, next) => {
      const answer = async () => {
        const { request, info } = fromNode(req);
        const response = await app.handler(request, info);
        // What the app does not answer (the page and its sources) is Vite's.
        if (response) await toNode(response, res);
        else next();
      };
      answer().catch(next);
    });
  },
});

export default defineConfig({
  // Writes third-party-notices.txt beside the page: what went into it and under which licences.
  plugins: [appServer(), licenceNotices({ app: APP.name })],
  server: { port, strictPort: true },
  // The Workbench comes in one piece; the page is for signed-in people, who load it once.
  build: { chunkSizeWarningLimit: 1000 },
});
