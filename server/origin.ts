/**
 * Changes count only when they come from the address they are sent to. Cookies hold for a whole host, whatever the
 * port, so the browser also sends the session along when a page on another port asks. Each address compares with
 * itself (`info.origin`), so DomusPagina can have several without a list of them.
 */
import type { RequestInfo } from "@basis-app/server";

/** True for a request that changes something and was sent by a page of another address. */
export function foreignChange(request: Request, { origin: own }: RequestInfo): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return false;
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  // A page without a referrer makes the browser send `null`, also to its own address.
  if (origin === "null") return site !== "same-origin";
  if (origin !== null) return origin !== own;
  // Browsers name the sender of every change in one of the two headers; without both it is a program, not a page.
  return site !== null && site !== "same-origin" && site !== "none";
}
