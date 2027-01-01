/**
 * The question before a change, for an assistant that connects without CustosHome: the first call answers with what
 * would happen and a token, and only the same call with that token does it. The token works once, for five minutes,
 * for the same tool and input, and as long as the site is still the one the person saw in the preview.
 */
import { createHash, randomBytes } from "node:crypto";

const MS = 5 * 60_000;
const MAX = 50;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

/** The same input gives the same text, in whatever order it was written. */
const plain = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

export function createConfirmations(clock: () => number = Date.now) {
  const open = new Map<string, { call: string; until: number }>();
  return {
    /** A token for exactly this call; `seen` is what the preview was made from. */
    ask(tool: string, input: unknown, seen: string): string {
      const now = clock();
      for (const [key, { until }] of open) if (until < now) open.delete(key);
      while (open.size >= MAX) open.delete(open.keys().next().value!);
      const token = randomBytes(24).toString("base64url");
      open.set(hash(token), { call: hash(plain([tool, input, seen])), until: now + MS });
      return token;
    },
    /** Uses the token up; false when it does not fit this call. */
    accept(token: string, tool: string, input: unknown, seen: string): boolean {
      const kept = open.get(hash(token));
      open.delete(hash(token));
      return (
        kept !== undefined &&
        kept.until >= clock() &&
        kept.call === hash(plain([tool, input, seen]))
      );
    },
  };
}
export type Confirmations = ReturnType<typeof createConfirmations>;
