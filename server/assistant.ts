/**
 * The tools for the assistant (`POST /mcp`, the assistant's key as bearer token). Each says whether it reads or
 * writes. CustosHome asks the person before each change by itself; for an assistant that connects directly, the admin
 * lets DomusPagina ask (`confirm.ts`). The assistant never sees a setting's value and cannot remove a site.
 */
import {
  Server,
  WebStandardStreamableHTTPServerTransport,
  type CallToolResult,
  type Tool,
} from "@modelcontextprotocol/server";
import type { Logger } from "@basis-app/workbench/server";
import { WAYS, homeAddress, type HomePort } from "../shared/access.ts";
import { ID, type SiteInfo } from "../shared/sites.ts";
import { createConfirmations } from "./confirm.ts";
import { record } from "./events.ts";
import type { Keys } from "./keys.ts";
import { SiteError, type Files, type Sites } from "./sites.ts";

const MANIFEST =
  'Every site has a site.json at the top: {"id": "budget", "name": "Budget", "description": "…", "files": "public", "start": "server.mjs", "settings": [{"key": "API_TOKEN", "name": "…", "help": "…", "secret": true, "required": true}]}. "files" is the folder served as it is (index.html first). "start" is optional: one Node.js file that listens on 127.0.0.1 at process.env.SITE_PORT and answers what is no file; bundle npm packages into it, native modules do not run. It may write only to the folder process.env.SITE_DATA (node:sqlite works); settings arrive as environment variables. The page is reached at /s/<id>/, so use relative addresses. A person decides in the Workbench where it is published and who may open it: a new site is published only inside the home network; some sites are open without sign-in, so show what visitors typed only as text, never as HTML. The server learns the visitor from the headers x-site-signed-in (yes or no) and, when signed in, x-site-user, x-site-email (each encodeURIComponent) and x-site-roles (names, each encodeURIComponent, joined by commas); the page in the browser gets the same from fetch("_person") as {signedIn, name, email, roles}.';
const site = { type: "string", pattern: "^[a-z][a-z0-9-]{0,39}$", description: "Id of the site." };
const note = { type: "string", maxLength: 200, description: "One line: what is new." };

const object = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: "object", properties, required, additionalProperties: false }) as Tool["inputSchema"];
const tool = (
  name: string,
  title: string,
  description: string,
  inputSchema: Tool["inputSchema"],
  /** `replace`: puts something else in the place of what people see; the versions before stay. */
  does: "read" | "write" | "replace",
): Tool => ({
  name,
  title,
  description,
  inputSchema,
  annotations: {
    title,
    readOnlyHint: does === "read",
    ...(does === "read" ? {} : { destructiveHint: does === "replace" }),
    openWorldHint: false,
  },
  // The word of the family for the same thing, as the rights of its apps use it.
  _meta: { "de.basis-app/kind": does === "read" ? "read" : "write" },
});

export const TOOLS: readonly Tool[] = [
  tool(
    "list_sites",
    "List sites",
    "Lists the sites with state, current version and which settings are still missing.",
    object({}),
    "read",
  ),
  tool(
    "list_files",
    "List the files of a site",
    "Lists the files of the current version with their size.",
    object({ site }, ["site"]),
    "read",
  ),
  tool(
    "read_file",
    "Read a file of a site",
    "Returns a text file of the current version, in parts of 15000 characters.",
    object(
      {
        site,
        path: { type: "string", maxLength: 200 },
        from: { type: "integer", minimum: 0, description: "Start at this character." },
      },
      ["site", "path"],
    ),
    "read",
  ),
  tool(
    "show_log",
    "Show what a site wrote",
    "Shows the last lines the site's server wrote, for finding errors.",
    object({ site, lines: { type: "integer", minimum: 1, maximum: 300 } }, ["site"]),
    "read",
  ),
  tool(
    "publish_files",
    "Publish changed files",
    `Adds, changes or removes files of a site and publishes the result as a new version; files not named stay. Creates the site when it does not exist. If the new version does not start, the one before keeps running. A site that a person took offline stays offline: the version is only stored. ${MANIFEST}`,
    object(
      {
        site,
        note,
        files: {
          type: "array",
          maxItems: 200,
          items: object(
            {
              path: { type: "string", maxLength: 200 },
              text: { type: "string", description: "Whole content of a text file." },
              base64: { type: "string", description: "Instead of text: content of another file." },
            },
            ["path"],
          ),
        },
        remove: { type: "array", maxItems: 200, items: { type: "string", maxLength: 200 } },
      },
      ["site", "note"],
    ),
    "replace",
  ),
  tool(
    "upload_link",
    "Get a link for a ZIP file",
    `Returns an address that takes one ZIP file with a whole new version of the site, once, within ten minutes: curl --fail-with-body -T site.zip "<address>". Use it instead of publish_files for many or large files. ${MANIFEST}`,
    object({ site, note }, ["site", "note"]),
    "replace",
  ),
  tool(
    "restart_site",
    "Restart a site",
    "Starts the current version again. Does not work for a site that a person took offline.",
    object({ site }, ["site"]),
    "write",
  ),
  tool(
    "go_back",
    "Go back to an earlier version",
    "Publishes an earlier version again. What the site saved itself stays as it is.",
    object({ site, version: { type: "integer", minimum: 1 } }, ["site", "version"]),
    "replace",
  ),
];
const writes = (name: string) =>
  TOOLS.some((t) => t.name === name && t.annotations?.readOnlyHint === false);

/** The input with the token. Not "confirmation": CustosHome keeps that name for its own question. */
const TOKEN = "confirmation_token";
/** The same tools where DomusPagina asks: each that changes something takes the token. */
const ASKING: readonly Tool[] = TOOLS.map((t) =>
  writes(t.name)
    ? {
        ...t,
        description: `${t.description} The first call changes nothing: it returns a preview and a token. Show the preview to the person, and call again with the token only after they agree.`,
        inputSchema: {
          ...t.inputSchema,
          properties: {
            ...t.inputSchema.properties,
            [TOKEN]: { type: "string", description: "From the preview, after the person agreed." },
          },
        },
      }
    : t,
);

const say = (text: string, isError = false): CallToolResult => ({
  content: [{ type: "text", text }],
  ...(isError ? { isError: true } : {}),
});
/** Where the site is published and who gets in without sign-in. */
const published = ({ access }: SiteInfo, home: HomePort | null): string => {
  const names = { internal: "inside the home network", external: "externally" };
  const ways = WAYS.filter((way) => access[way].on && (way === "external" || home));
  return ways.length
    ? `published ${ways
        .map(
          (way) =>
            `${names[way]}${access[way].public ? " (open to everybody without sign-in)" : ""}`,
        )
        .join(" and ")}`
    : "published nowhere, so nobody can open it until a person switches that on in the Workbench";
};
const line = (s: SiteInfo, home: HomePort | null) => {
  const missing = s.settings.filter((x) => x.required && !x.set).map((x) => x.name);
  return `${s.id} (${s.name}): ${s.state}, version ${s.current}${
    missing.length ? `, a person must still fill in: ${missing.join(", ")}` : ""
  }${s.state === "offline" ? "; a person took it offline, nobody can open it until a person puts it online again" : ""}${
    s.state === "offline" ? "" : `; ${published(s, home)}`
  }; earlier versions: ${
    s.versions
      .filter((v) => v.number !== s.current)
      .map((v) => v.number)
      .join(", ") || "none"
  }`;
};
const string = (value: unknown, name: string): string => {
  if (typeof value !== "string") throw new SiteError(`"${name}" is missing.`);
  return value;
};

/** The files of `publish_files`: new or changed ones, and those to remove. */
function changeOf(input: Record<string, unknown>): { files: Files; remove: string[] } {
  const files: Files = new Map();
  for (const entry of Array.isArray(input.files) ? input.files : []) {
    const f = (entry ?? {}) as Record<string, unknown>;
    const path = string(f.path, "path");
    files.set(
      path,
      typeof f.base64 === "string"
        ? Buffer.from(f.base64, "base64")
        : Buffer.from(string(f.text, `text of ${path}`)),
    );
  }
  const remove = Array.isArray(input.remove) ? input.remove.map(String) : [];
  if (!files.size && !remove.length) throw new SiteError("There is nothing to change.");
  return { files, remove };
}
const SHOWN = 20;
const listed = (title: string, paths: readonly string[]) =>
  paths.length
    ? [
        `${title} (${paths.length}): ${paths.slice(0, SHOWN).join(", ")}${
          paths.length > SHOWN ? ` and ${paths.length - SHOWN} more` : ""
        }`,
      ]
    : [];

export interface AssistantOptions {
  readonly sites: Sites;
  readonly keys: Keys;
  readonly publicUrl: () => string;
  /** The port for the home network; `null`: there is none. */
  readonly home: HomePort | null;
  readonly version: string;
  readonly logger: Logger;
}

export function createAssistant({
  sites,
  keys,
  publicUrl,
  home,
  version,
  logger,
}: AssistantOptions) {
  const confirmations = createConfirmations();

  /** What the call would change, in words for the person. Refuses what cannot work at all. */
  const preview = (name: string, input: Record<string, unknown>): string => {
    const id = string(input.site, "site");
    if (!ID.test(id)) throw new SiteError("The id of the site is not allowed.");
    const info = sites.has(id) ? sites.info(id) : null;
    const offline = info?.state === "offline" ? ["The site is offline and stays so."] : [];
    const noted = () => `Note: ${string(input.note, "note")}`;
    if (name === "publish_files") {
      const { files, remove } = changeOf(input);
      const will = sites.foresee(id, files, remove);
      return [
        will.isNew
          ? `Creates the site "${will.name}" (${id}) and puts it online. ${
              home
                ? "It opens at home only until a person publishes it externally."
                : "Nobody can open it until a person publishes it externally."
            }`
          : `Publishes a new version of "${will.name}" (${id}) in place of version ${info?.current}.`,
        noted(),
        ...listed("New files", will.added),
        ...listed("Changed files", will.changed),
        ...listed("Removed files", will.removed),
        ...offline,
      ].join("\n");
    }
    if (name === "upload_link")
      return [
        `Makes an address that takes one ZIP file within ten minutes. What is in it ${
          info
            ? `replaces version ${info.current} of "${info.name}" (${id})`
            : `becomes the site "${id}"`
        } without a further question.`,
        noted(),
        ...offline,
      ].join("\n");
    if (!info) throw new SiteError("There is no such site.", 404);
    if (name === "restart_site")
      return `Restarts "${info.name}" (${id}) with version ${info.current}.`;
    const version = info.versions.find((v) => v.number === Number(input.version));
    if (!version) throw new SiteError("This version is no longer there.", 404);
    return [
      `Goes back from version ${info.current} to version ${version.number} of "${info.name}" (${id}).`,
      `That version is from ${new Date(version.at).toISOString()}${version.note ? `: ${version.note}` : ""}`,
      "What the site saved itself stays as it is.",
      ...offline,
    ].join("\n");
  };

  /** Null when the change may happen now, otherwise the preview to show. */
  const question = (name: string, input: Record<string, unknown>, token: unknown) => {
    const text = preview(name, input);
    if (typeof token === "string") {
      if (confirmations.accept(token, name, input, text)) return null;
      throw new SiteError(
        `The token does not fit this call, is used up or too old, or the site has changed since. Call ${name} without "${TOKEN}" for a new preview.`,
      );
    }
    return `Nothing has changed yet. This would happen:\n\n${text}\n\nShow this to the person. Only after they agree, call ${name} again with the same input and "${TOKEN}": "${confirmations.ask(name, input, text)}". It works once, within five minutes.`;
  };

  const run = async (name: string, input: Record<string, unknown>): Promise<string> => {
    if (name === "list_sites")
      return (
        sites
          .list()
          .map((s) => line(s, home))
          .join("\n") || "There is no site yet."
      );
    const id = string(input.site, "site");
    if (!ID.test(id)) throw new SiteError("The id of the site is not allowed.");
    switch (name) {
      case "list_files":
        return sites
          .files(id)
          .map((f) => `${f.path} (${f.bytes} bytes)`)
          .join("\n");
      case "read_file": {
        const data = sites.read(id, string(input.path, "path"));
        if (data.includes(0)) return `Not a text file (${data.byteLength} bytes).`;
        const text = new TextDecoder().decode(data);
        const from = typeof input.from === "number" ? input.from : 0;
        const part = text.slice(from, from + 15_000);
        const next = from + part.length;
        return next < text.length ? `${part}\n[${text.length} characters, next: ${next}]` : part;
      }
      case "show_log":
        return (
          sites
            .log(id)
            .slice(-(typeof input.lines === "number" ? input.lines : 50))
            .join("\n") || "Nothing yet."
        );
      case "publish_files": {
        const { files, remove } = changeOf(input);
        const info = await sites.patch(id, files, remove, {
          from: "assistant",
          note: string(input.note, "note"),
        });
        if (info.state === "offline")
          return `Stored as a new version, not online. It was not started, so it is not known whether it runs. ${line(info, home)}`;
        const addresses = [
          ...(info.access.internal.on && home
            ? [`At home: ${homeAddress(home, "<address of DomusPagina at home>", id)}`]
            : []),
          ...(info.access.external.on ? [`From outside: ${publicUrl()}/s/${id}/`] : []),
        ];
        return [`Published. ${line(info, home)}`, ...addresses].join("\n");
      }
      case "upload_link": {
        const { token, until } = keys.link(id, string(input.note, "note"));
        record(logger, "info", "link-made", { site: id, until: new Date(until).toISOString() });
        return `${publicUrl()}/upload/${token}\nTakes one ZIP for "${id}" until ${new Date(until).toISOString()}.`;
      }
      case "restart_site":
        return line(await sites.restart(id), home);
      case "go_back":
        return line(await sites.goBack(id, Number(input.version)), home);
      default:
        throw new SiteError("There is no such tool.");
    }
  };

  return async (request: Request): Promise<Response | null> => {
    if (new URL(request.url).pathname !== "/mcp") return null;
    if (!(await keys.fits(request)))
      return new Response("The key does not fit.", {
        status: 401,
        headers: { "www-authenticate": "Bearer" },
      });
    const server = new Server({ name: "domuspagina", version }, { capabilities: { tools: {} } });
    server.setRequestHandler("tools/list", async () => ({
      tools: [...((await keys.asks()) ? ASKING : TOOLS)],
    }));
    server.setRequestHandler("tools/call", async ({ params }) => {
      try {
        const { [TOKEN]: token, ...input } = params.arguments ?? {};
        const asked =
          writes(params.name) && (await keys.asks()) ? question(params.name, input, token) : null;
        if (asked) {
          record(logger, "info", "tool-asks", { tool: params.name, site: input.site });
          return say(asked);
        }
        const answer = await run(params.name, input);
        record(logger, "info", "tool-used", {
          tool: params.name,
          ...(params.arguments?.site === undefined ? {} : { site: params.arguments.site }),
        });
        return say(answer);
      } catch (e) {
        if (e instanceof SiteError) {
          record(logger, "warn", "tool-refused", {
            tool: params.name,
            reason: e.message.split("\n")[0],
          });
          return say(e.message, true);
        }
        logger.error("A tool failed", { tool: params.name, error: String(e) });
        return say("That did not work. The log of DomusPagina says why.", true);
      }
    });
    // Each request stands on its own; nothing is kept between two.
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(request);
  };
}
