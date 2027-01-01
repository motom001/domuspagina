/** The key of the assistant (for CustosHome) and the one-time upload links. Only hashes are kept. */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Store } from "@basis-app/server";

const NAME = "domuspagina.assistant-key";
const ASKS = "domuspagina.assistant-asks";
const LINK_MS = 10 * 60_000;
const MAX_LINKS = 20;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

export interface AssistantKey {
  readonly hash: string;
  readonly at: number;
}

export function createKeys(settings: Store["settings"], clock: () => number = Date.now) {
  const links = new Map<string, { site: string; note: string; until: number }>();
  const read = async () => (await settings.get(NAME)) as AssistantKey | null | undefined;
  return {
    /** When the key was made, or null. */
    made: async () => (await read())?.at ?? null,
    /** A new key; the one before stops at once. Shown only now. */
    async create(): Promise<string> {
      const key = `dpai_${randomBytes(32).toString("base64url")}`;
      await settings.set(NAME, { hash: hash(key), at: clock() } satisfies AssistantKey);
      return key;
    },
    /**
     * Does DomusPagina itself ask before a change? Off for CustosHome, which asks the person on its own: its answer to
     * a yes has to be the change, not another question.
     */
    asks: async () => (await settings.get(ASKS)) === true,
    setAsks: (on: boolean) => settings.set(ASKS, on),
    async remove(): Promise<void> {
      await settings.set(NAME, null);
      links.clear();
    },
    async fits(request: Request): Promise<boolean> {
      const [, given] = /^Bearer (\S+)$/iu.exec(request.headers.get("authorization") ?? "") ?? [];
      const kept = await read();
      if (!given || !kept) return false;
      return timingSafeEqual(Buffer.from(hash(given), "hex"), Buffer.from(kept.hash, "hex"));
    },
    /** A link that takes one ZIP for one site, for ten minutes. */
    link(site: string, note: string): { token: string; until: number } {
      const now = clock();
      for (const [key, link] of links) if (link.until < now) links.delete(key);
      while (links.size >= MAX_LINKS) links.delete(links.keys().next().value!);
      const token = randomBytes(32).toString("base64url");
      links.set(hash(token), { site, note, until: now + LINK_MS });
      return { token, until: now + LINK_MS };
    },
    /** Uses the link up; null when it is unknown, used or too old. */
    useLink(token: string): { site: string; note: string } | null {
      const link = links.get(hash(token));
      links.delete(hash(token));
      return link && link.until >= clock() ? link : null;
    },
  };
}
export type Keys = ReturnType<typeof createKeys>;
